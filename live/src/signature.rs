//! The one secret shared with Laravel. Laravel signs two things with it: the tickets browsers bring
//! (who may listen to which table is Laravel's decision) and the changes it reports itself. What is
//! signed starts with its purpose, so one can never pass for the other.

use hmac::{Hmac, KeyInit, Mac};
use sha2::Sha256;

/// Tickets that last longer than this are refused, whoever signed them.
const LONGEST_TICKET: u64 = 3600;

#[derive(Clone)]
pub struct Signer {
    secret: Vec<u8>,
}

/// What a valid ticket allows: listening to one table, until a moment in Unix time.
#[derive(Debug, PartialEq)]
pub struct Ticket {
    pub table: u64,
    pub expires_at: u64,
}

impl Signer {
    pub fn new(secret: &str) -> Self {
        Self {
            secret: secret.as_bytes().to_vec(),
        }
    }

    fn mac(&self, purpose: &str, content: &[u8]) -> Hmac<Sha256> {
        let mut mac = Hmac::<Sha256>::new_from_slice(&self.secret).expect("HMAC takes a key of any length");
        mac.update(purpose.as_bytes());
        mac.update(b":");
        mac.update(content);
        mac
    }

    /// Compares in constant time.
    fn matches(&self, purpose: &str, content: &[u8], signature: &str) -> bool {
        from_hex(signature).is_some_and(|bytes| self.mac(purpose, content).verify_slice(&bytes).is_ok())
    }

    pub fn is_change(&self, body: &[u8], signature: &str) -> bool {
        self.matches("change", body, signature)
    }

    /// Reads `<table>.<expires at>.<signature>`; None when it is malformed, forged or out of date.
    pub fn ticket(&self, text: &str, now: u64) -> Option<Ticket> {
        let (claim, signature) = text.rsplit_once('.')?;
        if !self.matches("ticket", claim.as_bytes(), signature) {
            return None;
        }
        let (table, expires_at) = claim.split_once('.')?;
        let ticket = Ticket {
            table: table.parse().ok()?,
            expires_at: expires_at.parse().ok()?,
        };

        (ticket.expires_at > now && ticket.expires_at - now <= LONGEST_TICKET).then_some(ticket)
    }

    #[cfg(test)]
    pub fn sign(&self, purpose: &str, content: &str) -> String {
        let bytes = self.mac(purpose, content.as_bytes()).finalize().into_bytes();
        bytes.iter().map(|byte| format!("{byte:02x}")).collect()
    }
}

fn from_hex(text: &str) -> Option<Vec<u8>> {
    if !text.len().is_multiple_of(2) || !text.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return None;
    }
    (0..text.len())
        .step_by(2)
        .map(|at| u8::from_str_radix(&text[at..at + 2], 16).ok())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: u64 = 2_000_000_000;

    fn ticket(signer: &Signer, table: u64, expires_at: u64) -> String {
        let claim = format!("{table}.{expires_at}");
        format!("{claim}.{}", signer.sign("ticket", &claim))
    }

    #[test]
    fn a_signed_ticket_opens_its_table() {
        let signer = Signer::new("a secret");
        assert_eq!(
            signer.ticket(&ticket(&signer, 5, NOW + 900), NOW),
            Some(Ticket {
                table: 5,
                expires_at: NOW + 900
            })
        );
    }

    #[test]
    fn old_forged_and_broken_tickets_are_refused() {
        let signer = Signer::new("a secret");
        let good = ticket(&signer, 5, NOW + 900);
        let refused = [
            ticket(&signer, 5, NOW),
            ticket(&signer, 5, NOW + LONGEST_TICKET + 1),
            ticket(&Signer::new("another secret"), 5, NOW + 900),
            good.replacen('5', "6", 1),
            good[..good.len() - 2].to_string(),
            format!("5.{}.", NOW + 900),
            // A signed change is not a ticket.
            format!("5.{}.{}", NOW + 900, signer.sign("change", &format!("5.{}", NOW + 900))),
            "é.é.é".to_string(),
            String::new(),
        ];
        for text in refused {
            assert_eq!(signer.ticket(&text, NOW), None, "{text:?}");
        }
    }

    /// The same numbers are in backend/tests/Feature/LiveTableTest.php: both sides must agree.
    #[test]
    fn signs_the_way_laravel_does() {
        let signer = Signer::new("shared-test-secret");
        assert_eq!(
            signer.sign("ticket", "5.2000000900"),
            include_str!("../tests/ticket-signature.txt").trim()
        );
    }
}
