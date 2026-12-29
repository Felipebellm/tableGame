//! Who is listening to which table.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard};

use tokio::sync::broadcast::{self, Receiver, Sender};

/// Changes kept for a listener that falls behind. One that misses some is told to look again anyway.
const BACKLOG: usize = 32;

type Tables = HashMap<u64, Sender<Arc<str>>>;

#[derive(Clone, Default)]
pub struct Hub {
    tables: Arc<Mutex<Tables>>,
}

impl Hub {
    fn tables(&self) -> MutexGuard<'_, Tables> {
        self.tables.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    pub fn listen(&self, table: u64) -> Listener {
        let changes = self
            .tables()
            .entry(table)
            .or_insert_with(|| broadcast::channel(BACKLOG).0)
            .subscribe();
        Listener {
            hub: self.clone(),
            table,
            changes: Some(changes),
        }
    }

    /// Passes a change on to everyone listening to the table. With nobody there it goes nowhere.
    pub fn tell(&self, table: u64, change: &str) {
        if let Some(sender) = self.tables().get(&table) {
            let _ = sender.send(change.into());
        }
    }
}

/// One open page. A table is forgotten when its last listener goes.
pub struct Listener {
    hub: Hub,
    table: u64,
    changes: Option<Receiver<Arc<str>>>,
}

impl Listener {
    pub fn changes(&mut self) -> &mut Receiver<Arc<str>> {
        self.changes
            .as_mut()
            .expect("a listener keeps its receiver until it is dropped")
    }
}

impl Drop for Listener {
    fn drop(&mut self) {
        let mut tables = self.hub.tables();
        self.changes = None;
        if tables
            .get(&self.table)
            .is_some_and(|sender| sender.receiver_count() == 0)
        {
            tables.remove(&self.table);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn a_change_reaches_its_table_and_no_other() {
        let hub = Hub::default();
        let (mut ana, mut bruno, mut elsewhere) = (hub.listen(5), hub.listen(5), hub.listen(6));

        hub.tell(5, "hit");

        assert_eq!(&*ana.changes().recv().await.unwrap(), "hit");
        assert_eq!(&*bruno.changes().recv().await.unwrap(), "hit");
        assert!(elsewhere.changes().try_recv().is_err());
    }

    #[test]
    fn a_table_nobody_listens_to_is_forgotten() {
        let hub = Hub::default();
        let (ana, bruno) = (hub.listen(5), hub.listen(5));

        drop(ana);
        assert_eq!(hub.tables().len(), 1);
        drop(bruno);
        assert!(hub.tables().is_empty());

        hub.tell(5, "nobody hears this");
        assert!(hub.tables().is_empty());
    }
}
