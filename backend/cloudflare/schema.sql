-- The database of the Dinners site (Cloudflare D1): one row per note, recipe, photo, person and signed-in device
CREATE TABLE meta (id INTEGER PRIMARY KEY CHECK (id = 1), rev INTEGER NOT NULL, copied INTEGER, kinds TEXT); -- copied: when the data came from Google Drive
INSERT INTO meta (id, rev) VALUES (1, 1);
-- pass: SHA-256 of salt and the password as the browser stretched it. NULL until the person has chosen one here. reset, until: a code from Ryan
CREATE TABLE accounts (slug TEXT PRIMARY KEY, name TEXT NOT NULL, first INTEGER NOT NULL DEFAULT 0, salt TEXT, pass TEXT, made INTEGER, reset TEXT, until INTEGER);
INSERT INTO accounts (slug, name, first) VALUES ('ryan', 'Ryan', 1), ('micaela', 'Micaela', 1), ('abby', 'Abby', 1), ('leandre', 'Leandre', 1), ('guest', 'Guest', 1);
CREATE TABLE old (name TEXT PRIMARY KEY, value TEXT); -- the hashed passwords from before the move, for a first sign-in, and the access password
CREATE TABLE devices (hash TEXT PRIMARY KEY, who TEXT NOT NULL, made INTEGER NOT NULL);
CREATE INDEX devices_who ON devices (who);
CREATE TABLE tries (what TEXT PRIMARY KEY, n INTEGER NOT NULL, since INTEGER NOT NULL);
-- readers: '' for every member, or ',ryan,micaela,'. guest: 1 when a guest may read it
CREATE TABLE notes (id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, key TEXT NOT NULL, ver TEXT NOT NULL, text TEXT NOT NULL, readers TEXT NOT NULL, guest INTEGER NOT NULL, gone INTEGER NOT NULL DEFAULT 0, once TEXT UNIQUE);
CREATE UNIQUE INDEX notes_name ON notes (kind, key) WHERE gone = 0;
CREATE TABLE incoming (id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, key TEXT NOT NULL, ver TEXT NOT NULL, text TEXT NOT NULL, readers TEXT NOT NULL, guest INTEGER NOT NULL);
-- small and sharp: {"type":"image/jpeg","data":"base64"}, as the site asks for them
CREATE TABLE photos (key TEXT PRIMARY KEY, name TEXT NOT NULL, small TEXT, sharp TEXT);
CREATE TABLE push_keys (id INTEGER PRIMARY KEY, private TEXT NOT NULL, public TEXT NOT NULL);
CREATE TABLE alerts (endpoint TEXT PRIMARY KEY, hash TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, tz TEXT NOT NULL, timers INTEGER NOT NULL, defrost INTEGER NOT NULL, sent TEXT);
CREATE TABLE snapshots (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL, name TEXT NOT NULL, first INTEGER NOT NULL, salt TEXT, pass TEXT, why TEXT NOT NULL, made INTEGER NOT NULL);
CREATE TABLE snapshot_notes (snap INTEGER NOT NULL, id TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL, key TEXT NOT NULL, ver TEXT NOT NULL, text TEXT NOT NULL, readers TEXT NOT NULL, guest INTEGER NOT NULL, PRIMARY KEY (snap, id));
CREATE TABLE readers (name TEXT PRIMARY KEY, hash TEXT NOT NULL); -- keys of the Google scripts, hashed: 'calendar' and, during the move, 'mover'
