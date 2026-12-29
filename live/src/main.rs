//! Tells open Table Game pages the moment something at their table changes, so nobody waits for the
//! next refresh. It carries no game data: a page that hears about a change asks Laravel for it, as
//! always. Laravel stays in charge of who sees what, and if this stops, pages go back to asking every
//! few seconds.
//!
//! - `GET /api/live?ticket=…`: a page listening, as Server-Sent Events. nginx passes only this one on.
//! - `POST /changes`: Laravel reporting a change, signed. Reachable inside the Docker network only.
//! - `GET /health`: for Docker.

mod hub;
mod signature;

use std::convert::Infallible;
use std::io::{Read, Write};
use std::process::ExitCode;
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use axum::Router;
use axum::body::Bytes;
use axum::extract::{DefaultBodyLimit, Query, State};
use axum::http::{HeaderMap, StatusCode, header};
use axum::response::sse::{Event, Sse};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use futures_util::stream::{Stream, unfold};
use serde::{Deserialize, Serialize};
use tokio::sync::broadcast::error::RecvError;
use tokio::sync::{OwnedSemaphorePermit, Semaphore};
use tokio::time::{Instant, Interval, MissedTickBehavior, interval_at, sleep_until};

use hub::{Hub, Listener};
use signature::Signer;

const PORT: u16 = 9100;
/// Open pages at once, over every table. Past this, a page is turned away and keeps asking by itself.
const MOST_LISTENERS: usize = 1000;
/// How often a quiet stream shows it is alive. Pages give up on one that says nothing for longer.
const BEAT: Duration = Duration::from_secs(20);
const SHORTEST_SECRET: usize = 16;

#[derive(Clone)]
struct App {
    hub: Hub,
    signer: Signer,
    seats: Arc<Semaphore>,
}

impl App {
    fn new(secret: &str) -> Self {
        Self {
            hub: Hub::default(),
            signer: Signer::new(secret),
            seats: Arc::new(Semaphore::new(MOST_LISTENERS)),
        }
    }

    fn router(self) -> Router {
        Router::new()
            .route("/api/live", get(listen))
            .route("/changes", post(change))
            .route("/health", get(|| async { "ok" }))
            .layer(DefaultBodyLimit::max(4096))
            .with_state(self)
    }
}

#[derive(Deserialize)]
struct ListenQuery {
    #[serde(default)]
    ticket: String,
}

async fn listen(State(app): State<App>, Query(query): Query<ListenQuery>) -> Response {
    let now = unix_now();
    // The page may come from another address in development. The ticket is what lets it in, no cookie.
    let open_to_all = [(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")];

    let Some(ticket) = app.signer.ticket(&query.ticket, now) else {
        return (
            StatusCode::UNAUTHORIZED,
            open_to_all,
            "This ticket is missing, wrong or out of date.",
        )
            .into_response();
    };
    let Ok(seat) = app.seats.clone().try_acquire_owned() else {
        return (StatusCode::SERVICE_UNAVAILABLE, open_to_all, "Too many open pages.").into_response();
    };

    let ends = Instant::now() + Duration::from_secs(ticket.expires_at - now);
    let mut headers = HeaderMap::new();
    headers.insert(
        header::ACCESS_CONTROL_ALLOW_ORIGIN,
        "*".parse().expect("a plain header value"),
    );
    // Every proxy on the way must pass each event on at once.
    headers.insert(
        header::CACHE_CONTROL,
        "no-cache, no-transform".parse().expect("a plain header value"),
    );
    headers.insert("x-accel-buffering", "no".parse().expect("a plain header value"));

    (headers, Sse::new(events(app.hub.listen(ticket.table), seat, ends))).into_response()
}

struct Listening {
    listener: Listener,
    _seat: OwnedSemaphorePermit,
    beat: Interval,
    ends: Instant,
    greeted: bool,
}

/// `ready` first, so the page knows events do get through; then `changed` for each change and `beat`
/// when it is quiet. It ends with the ticket: the page brings a new one, if Laravel still gives it one.
fn events(
    listener: Listener,
    seat: OwnedSemaphorePermit,
    ends: Instant,
) -> impl Stream<Item = Result<Event, Infallible>> {
    let mut beat = interval_at(Instant::now() + BEAT, BEAT);
    beat.set_missed_tick_behavior(MissedTickBehavior::Delay);

    unfold(
        Listening {
            listener,
            _seat: seat,
            beat,
            ends,
            greeted: false,
        },
        |mut page| async move {
            if !page.greeted {
                page.greeted = true;
                return Some((Ok(event("ready", "{}")), page));
            }
            let next = tokio::select! {
                biased;
                () = sleep_until(page.ends) => return None,
                change = page.listener.changes().recv() => match change {
                    Ok(change) => event("changed", &change),
                    // Some were missed: look at everything again.
                    Err(RecvError::Lagged(_)) => event("changed", "{}"),
                    Err(RecvError::Closed) => return None,
                },
                _ = page.beat.tick() => event("beat", "{}"),
            };
            Some((Ok(next), page))
        },
    )
}

/// Browsers skip events without data, so each one has some.
fn event(name: &str, data: &str) -> Event {
    Event::default().event(name).data(data)
}

/// What Laravel reports. With neither a character nor a topic, the change is about the whole table.
#[derive(Deserialize)]
struct Change {
    table: u64,
    #[serde(flatten)]
    news: News,
}

/// The part pages hear. `topic` is what else changed, such as "map", for the pages that show it.
/// `revision` lets the page that made the change see it is already up to date.
#[derive(Deserialize, Serialize)]
struct News {
    #[serde(skip_serializing_if = "Option::is_none")]
    topic: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    character: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    revision: Option<String>,
}

async fn change(State(app): State<App>, headers: HeaderMap, body: Bytes) -> StatusCode {
    let signature = headers
        .get("x-signature")
        .and_then(|value| value.to_str().ok())
        .unwrap_or_default();
    if !app.signer.is_change(&body, signature) {
        return StatusCode::UNAUTHORIZED;
    }
    let Ok(change) = serde_json::from_slice::<Change>(&body) else {
        return StatusCode::UNPROCESSABLE_ENTITY;
    };
    let Ok(news) = serde_json::to_string(&change.news) else {
        return StatusCode::INTERNAL_SERVER_ERROR;
    };
    app.hub.tell(change.table, &news);
    StatusCode::NO_CONTENT
}

fn unix_now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |time| time.as_secs())
}

fn main() -> ExitCode {
    if std::env::args().nth(1).as_deref() == Some("health") {
        return if healthy() {
            ExitCode::SUCCESS
        } else {
            ExitCode::FAILURE
        };
    }

    let secret = std::env::var("LIVE_SECRET").unwrap_or_default();
    if secret.len() < SHORTEST_SECRET {
        eprintln!(
            "LIVE_SECRET is missing or shorter than {SHORTEST_SECRET} characters. It must match the one in backend/.env."
        );
        return ExitCode::FAILURE;
    }

    // One thread is plenty: it only passes short messages on.
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .expect("the runtime starts");
    match runtime.block_on(serve(App::new(&secret))) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("Stopped: {error}");
            ExitCode::FAILURE
        }
    }
}

async fn serve(app: App) -> std::io::Result<()> {
    let listener = tokio::net::TcpListener::bind(("0.0.0.0", PORT)).await?;
    println!("Listening on port {PORT}.");

    // Streams never finish by themselves, so stopping doesn't wait for them: pages connect again.
    tokio::select! {
        result = async { axum::serve(listener, app.router()).await } => result,
        () = asked_to_stop() => Ok(()),
    }
}

#[cfg(unix)]
async fn asked_to_stop() {
    use tokio::signal::unix::{SignalKind, signal};
    let mut terminate = signal(SignalKind::terminate()).expect("the signal handler installs");
    let mut interrupt = signal(SignalKind::interrupt()).expect("the signal handler installs");
    tokio::select! { _ = terminate.recv() => {}, _ = interrupt.recv() => {} }
}

#[cfg(not(unix))]
async fn asked_to_stop() {
    let _ = tokio::signal::ctrl_c().await;
}

/// `tablegame-live health`: the image has no shell or curl, so the program checks on itself.
fn healthy() -> bool {
    let check = || -> std::io::Result<String> {
        let mut stream = std::net::TcpStream::connect(("127.0.0.1", PORT))?;
        stream.set_read_timeout(Some(Duration::from_secs(2)))?;
        stream.write_all(b"GET /health HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n")?;
        let mut answer = String::new();
        stream.read_to_string(&mut answer)?;
        Ok(answer)
    };
    check().is_ok_and(|answer| answer.starts_with("HTTP/1.1 200"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use axum::http::Request;
    use http_body_util::BodyExt;
    use tower::ServiceExt;

    const SECRET: &str = "a secret for the tests";

    fn ticket(table: u64, seconds: u64) -> String {
        let claim = format!("{table}.{}", unix_now() + seconds);
        format!("{claim}.{}", Signer::new(SECRET).sign("ticket", &claim))
    }

    async fn open(app: &App, ticket: &str) -> Response {
        let request = Request::get(format!("/api/live?ticket={ticket}"))
            .body(Body::empty())
            .unwrap();
        app.clone().router().oneshot(request).await.unwrap()
    }

    async fn report(app: &App, body: &str, signature: &str) -> StatusCode {
        let request = Request::post("/changes")
            .header("x-signature", signature)
            .body(Body::from(body.to_string()))
            .unwrap();
        app.clone().router().oneshot(request).await.unwrap().status()
    }

    async fn next(body: &mut Body) -> Option<String> {
        let frame = body.frame().await?.unwrap();
        Some(String::from_utf8(frame.into_data().unwrap().to_vec()).unwrap())
    }

    #[tokio::test]
    async fn a_page_hears_a_change_at_its_table() {
        let app = App::new(SECRET);
        let response = open(&app, &ticket(5, 900)).await;
        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(response.headers()["content-type"], "text/event-stream");
        assert_eq!(response.headers()["x-accel-buffering"], "no");
        let mut page = response.into_body();
        assert_eq!(next(&mut page).await.unwrap(), "event: ready\ndata: {}\n\n");

        let signer = Signer::new(SECRET);
        for body in [
            r#"{"table":6,"character":1}"#,
            r#"{"table":5,"character":12,"revision":"abc"}"#,
            r#"{"table":5,"topic":"map"}"#,
            r#"{"table":5}"#,
        ] {
            assert_eq!(
                report(&app, body, &signer.sign("change", body)).await,
                StatusCode::NO_CONTENT
            );
        }

        assert_eq!(
            next(&mut page).await.unwrap(),
            "event: changed\ndata: {\"character\":12,\"revision\":\"abc\"}\n\n"
        );
        assert_eq!(
            next(&mut page).await.unwrap(),
            "event: changed\ndata: {\"topic\":\"map\"}\n\n"
        );
        assert_eq!(next(&mut page).await.unwrap(), "event: changed\ndata: {}\n\n");
    }

    #[tokio::test]
    async fn without_a_good_ticket_nobody_listens() {
        let app = App::new(SECRET);
        for bad in ["", "5.1.00", "nonsense"] {
            assert_eq!(open(&app, bad).await.status(), StatusCode::UNAUTHORIZED);
        }
        let bare = app
            .clone()
            .router()
            .oneshot(Request::get("/api/live").body(Body::empty()).unwrap())
            .await
            .unwrap();
        assert_eq!(bare.status(), StatusCode::UNAUTHORIZED);
    }

    #[tokio::test]
    async fn only_laravel_reports_changes() {
        let app = App::new(SECRET);
        let body = r#"{"table":5}"#;
        assert_eq!(report(&app, body, "").await, StatusCode::UNAUTHORIZED);
        assert_eq!(
            report(&app, body, &Signer::new("someone else").sign("change", body)).await,
            StatusCode::UNAUTHORIZED
        );
        assert_eq!(
            report(&app, body, &Signer::new(SECRET).sign("ticket", body)).await,
            StatusCode::UNAUTHORIZED
        );
        let broken = r#"{"character":5}"#;
        assert_eq!(
            report(&app, broken, &Signer::new(SECRET).sign("change", broken)).await,
            StatusCode::UNPROCESSABLE_ENTITY
        );
    }

    #[tokio::test(start_paused = true)]
    async fn a_quiet_stream_beats_and_ends_with_its_ticket() {
        let app = App::new(SECRET);
        let mut page = open(&app, &ticket(5, 50)).await.into_body();
        assert!(next(&mut page).await.unwrap().starts_with("event: ready"));
        assert!(next(&mut page).await.unwrap().starts_with("event: beat"));
        assert!(next(&mut page).await.unwrap().starts_with("event: beat"));
        assert_eq!(next(&mut page).await, None);
    }

    #[tokio::test]
    async fn a_full_house_turns_pages_away_until_one_leaves() {
        let app = App {
            seats: Arc::new(Semaphore::new(1)),
            ..App::new(SECRET)
        };
        let first = open(&app, &ticket(5, 900)).await;
        assert_eq!(
            open(&app, &ticket(5, 900)).await.status(),
            StatusCode::SERVICE_UNAVAILABLE
        );
        drop(first);
        assert_eq!(open(&app, &ticket(5, 900)).await.status(), StatusCode::OK);
    }
}
