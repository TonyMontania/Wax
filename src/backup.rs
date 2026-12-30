//! Backups: a zip with what can't be made again (playlists, favorites, ratings, plays, settings and
//! chosen images). The library list, lyrics and online answers are left out: Wax finds them again.

use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};

use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;
use zip::write::SimpleFileOptions;

use crate::data_dir;

const FILES: [&str; 5] = ["state.json", "history.jsonl", "loudness.json", "analysis.json", "scrobble_queue.json"];
const FOLDERS: [&str; 3] = ["playlists", "covers", "artists"];
/// Automatic backups kept
const KEEP: usize = 3;

/// A backup was just restored: the state in memory is the old one and must not be saved over it
pub static RESTORED: AtomicBool = AtomicBool::new(false);

/// Where automatic backups go: next to the data folder, unless another one was chosen
fn folder(dir: Option<String>) -> PathBuf {
    dir.map(PathBuf::from).unwrap_or_else(|| data_dir().with_file_name("Wax backups"))
}

fn write_backup(data: &Path, to: &Path) -> Result<(), String> {
    let err = |e: std::io::Error| e.to_string();
    if let Some(dir) = to.parent() {
        fs::create_dir_all(dir).map_err(err)?;
    }
    let mut files: Vec<String> = FILES.iter().filter(|f| data.join(f).is_file()).map(|f| f.to_string()).collect();
    for d in FOLDERS {
        let Ok(rd) = fs::read_dir(data.join(d)) else { continue };
        files.extend(rd.flatten().filter(|e| e.path().is_file()).map(|e| format!("{d}/{}", e.file_name().to_string_lossy())));
    }
    let tmp = to.with_extension("part");
    let write = || -> Result<(), String> {
        let mut zip = zip::ZipWriter::new(fs::File::create(&tmp).map_err(err)?);
        for f in &files {
            let bytes = fs::read(data.join(f)).map_err(err)?;
            zip.start_file(f.as_str(), SimpleFileOptions::default()).map_err(|e| e.to_string())?;
            zip.write_all(&bytes).map_err(err)?;
        }
        zip.finish().map_err(|e| e.to_string())?;
        // Read back before calling it a backup
        read_backup(&tmp)?;
        fs::rename(&tmp, to).map_err(err)
    };
    write().inspect_err(|_| {
        let _ = fs::remove_file(&tmp);
    })
}

/// The files of a backup, all of them checked: nothing is touched if it isn't a good one
fn read_backup(from: &Path) -> Result<Vec<(String, Vec<u8>)>, String> {
    let mut zip = zip::ZipArchive::new(fs::File::open(from).map_err(|e| e.to_string())?).map_err(|_| "it isn't a Wax backup")?;
    let mut out = Vec::new();
    for i in 0..zip.len() {
        let mut f = zip.by_index(i).map_err(|e| e.to_string())?;
        let name = f.name().to_string();
        let known = match name.split_once('/') {
            None => FILES.contains(&name.as_str()),
            Some((d, file)) => FOLDERS.contains(&d) && !file.is_empty() && !file.contains(['/', '\\', ':']) && file != "..",
        };
        if known {
            let mut bytes = Vec::new();
            f.read_to_end(&mut bytes).map_err(|e| format!("the backup is damaged: {e}"))?;
            out.push((name, bytes));
        }
    }
    let state = out.iter().find(|(n, _)| n == "state.json").and_then(|(_, b)| serde_json::from_slice::<serde_json::Value>(b).ok());
    if !state.is_some_and(|s| s["playlists"].is_array()) {
        return Err("it isn't a Wax backup".into());
    }
    Ok(out)
}

fn restore(from: &Path, data: &Path) -> Result<(), String> {
    let mut files = read_backup(from)?;
    // The state goes last: if something fails before, playlists and settings are still the current ones
    files.sort_by_key(|(n, _)| n == "state.json");
    for (name, bytes) in files {
        let to = data.join(&name);
        let tmp = data.join("restore.tmp");
        if let Some(dir) = to.parent() {
            fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }
        fs::write(&tmp, bytes).and_then(|_| fs::rename(&tmp, &to)).map_err(|e| format!("{name}: {e}"))?;
    }
    Ok(())
}

/// Deletes the oldest automatic backups (only those: "Wax auto <date>.zip")
fn prune(dir: &Path) {
    let Ok(rd) = fs::read_dir(dir) else { return };
    let mut old: Vec<PathBuf> = rd
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.file_name().is_some_and(|n| n.to_string_lossy().starts_with("Wax auto ")) && p.extension().is_some_and(|e| e == "zip"))
        .collect();
    old.sort();
    for p in old.iter().rev().skip(KEEP) {
        let _ = fs::remove_file(p);
    }
}

#[tauri::command]
pub fn backup_folder(dir: Option<String>) -> String {
    folder(dir).to_string_lossy().into_owned()
}

/// Asks where, and saves a backup there. `day` is today's date, for its name.
#[tauri::command]
pub async fn backup_save(app: AppHandle, day: String) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let name = crate::file_name(&format!("Wax backup {day}.zip"));
        let Some(file) = app.dialog().file().set_title("Save a backup").set_file_name(name).add_filter("Wax backup", &["zip"]).blocking_save_file() else {
            return Ok(None);
        };
        let to = file.into_path().map_err(|e| e.to_string())?;
        write_backup(&data_dir(), &to)?;
        Ok(Some(to.to_string_lossy().into_owned()))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn backup_auto(dir: Option<String>, day: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let dir = folder(dir);
        write_backup(&data_dir(), &dir.join(crate::file_name(&format!("Wax auto {day}.zip"))))?;
        prune(&dir);
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Asks for a backup and puts it back; what there was is saved first. Wax has to restart after it.
#[tauri::command]
pub async fn backup_restore(app: AppHandle, dir: Option<String>, day: String) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let dir = folder(dir);
        let Some(file) = app.dialog().file().set_title("Restore a backup").set_directory(&dir).add_filter("Wax backup", &["zip"]).blocking_pick_file() else {
            return Ok(false);
        };
        let from = file.into_path().map_err(|e| e.to_string())?;
        read_backup(&from)?;
        write_backup(&data_dir(), &dir.join(crate::file_name(&format!("Wax before restoring {day}.zip"))))?;
        RESTORED.store(true, Ordering::Relaxed);
        restore(&from, &data_dir()).inspect_err(|_| RESTORED.store(false, Ordering::Relaxed))?;
        Ok(true)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saves_and_restores() {
        let root = std::env::temp_dir().join("wax_backup_test");
        let _ = fs::remove_dir_all(&root);
        let (data, zip) = (root.join("data"), root.join("out").join("b.zip"));
        fs::create_dir_all(data.join("covers")).unwrap();
        fs::create_dir_all(data.join("cache")).unwrap();
        let state = r#"{"playlists":[{"name":"夏"}],"plays":{"a":3}}"#;
        fs::write(data.join("state.json"), state).unwrap();
        fs::write(data.join("covers/Ünï - x.jpg"), [1, 2, 3]).unwrap();
        fs::write(data.join("library.json"), "[]").unwrap();
        write_backup(&data, &zip).unwrap();
        let names: Vec<String> = read_backup(&zip).unwrap().into_iter().map(|f| f.0).collect();
        assert_eq!(names, ["state.json", "covers/Ünï - x.jpg"]);

        fs::write(data.join("state.json"), "damaged").unwrap();
        fs::remove_file(data.join("covers/Ünï - x.jpg")).unwrap();
        restore(&zip, &data).unwrap();
        assert_eq!(fs::read_to_string(data.join("state.json")).unwrap(), state);
        assert_eq!(fs::read(data.join("covers/Ünï - x.jpg")).unwrap(), [1, 2, 3]);

        // A damaged state isn't saved as a good backup, and the previous one stays
        fs::write(data.join("state.json"), "damaged").unwrap();
        assert!(write_backup(&data, &zip).is_err() && read_backup(&zip).is_ok());
        // Other zips, and paths that leave the folder, change nothing
        for (name, body) in [("other.txt", "x"), ("../state.json", state)] {
            let bad = root.join("bad.zip");
            let mut z = zip::ZipWriter::new(fs::File::create(&bad).unwrap());
            z.start_file(name, SimpleFileOptions::default()).unwrap();
            z.write_all(body.as_bytes()).unwrap();
            z.finish().unwrap();
            assert!(restore(&bad, &data).is_err());
        }
        // Half a file
        let whole = fs::read(&zip).unwrap();
        fs::write(root.join("half.zip"), &whole[..whole.len() / 2]).unwrap();
        assert!(restore(&root.join("half.zip"), &data).is_err());
        assert_eq!(fs::read_to_string(data.join("state.json")).unwrap(), "damaged");

        // Only the last automatic ones stay; the rest of the folder isn't touched
        let out = root.join("out");
        for d in 1..=5 {
            fs::write(out.join(format!("Wax auto 2026-01-0{d}.zip")), "x").unwrap();
        }
        prune(&out);
        let mut left: Vec<String> = fs::read_dir(&out).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().into_owned()).collect();
        left.sort();
        assert_eq!(left, ["Wax auto 2026-01-03.zip", "Wax auto 2026-01-04.zip", "Wax auto 2026-01-05.zip", "b.zip"]);
        let _ = fs::remove_dir_all(&root);
    }
}
