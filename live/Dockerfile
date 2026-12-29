FROM rust:1-alpine AS build

WORKDIR /src

# The libraries first, in a layer of their own: they are only compiled again when they change.
COPY Cargo.toml Cargo.lock ./
RUN mkdir src && echo 'fn main() {}' > src/main.rs && cargo build --release --locked && rm -r src

COPY src ./src
RUN touch src/main.rs && cargo build --release --locked

# Nothing but the program: a few megabytes, no shell.
FROM scratch

COPY --from=build /src/target/release/tablegame-live /tablegame-live

USER 65534:65534
EXPOSE 9100

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD ["/tablegame-live", "health"]

ENTRYPOINT ["/tablegame-live"]
