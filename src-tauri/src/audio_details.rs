use std::{path::Path, process::Command};

pub(crate) fn get_audio_metadata(path: &Path) -> (Option<f64>, Option<u32>) {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    if ext == "wav" {
        if let Ok(mut f) = std::fs::File::open(path) {
            use std::io::{Read, Seek, SeekFrom};
            let mut buf = [0u8; 12];
            if f.read_exact(&mut buf).is_ok() {
                if &buf[0..4] == b"RIFF" && &buf[8..12] == b"WAVE" {
                    let mut sample_rate = None;
                    let mut bytes_per_sec = None;
                    let mut duration = None;

                    let mut chunk_header = [0u8; 8];
                    while f.read_exact(&mut chunk_header).is_ok() {
                        let chunk_id = &chunk_header[0..4];
                        let chunk_size = u32::from_le_bytes([
                            chunk_header[4],
                            chunk_header[5],
                            chunk_header[6],
                            chunk_header[7],
                        ]) as u64;

                        if chunk_id == b"fmt " {
                            if chunk_size > 1024 * 1024 {
                                // Sanity check to prevent OOM
                                break;
                            }
                            let mut fmt_chunk = vec![0u8; chunk_size as usize];
                            if f.read_exact(&mut fmt_chunk).is_ok() {
                                if chunk_size >= 16 {
                                    let sr = u32::from_le_bytes([
                                        fmt_chunk[4],
                                        fmt_chunk[5],
                                        fmt_chunk[6],
                                        fmt_chunk[7],
                                    ]);
                                    let bps = u32::from_le_bytes([
                                        fmt_chunk[8],
                                        fmt_chunk[9],
                                        fmt_chunk[10],
                                        fmt_chunk[11],
                                    ]);
                                    sample_rate = Some(sr);
                                    bytes_per_sec = Some(bps);
                                }
                            } else {
                                break;
                            }
                        } else if chunk_id == b"data" {
                            if let Some(bps) = bytes_per_sec {
                                if bps > 0 {
                                    duration = Some(chunk_size as f64 / bps as f64);
                                }
                            }
                            break; // Done reading metadata
                        } else {
                            // Skip this chunk
                            if f.seek(SeekFrom::Current(chunk_size as i64)).is_err() {
                                break;
                            }
                        }
                    }

                    if duration.is_some() || sample_rate.is_some() {
                        return (duration, sample_rate);
                    }
                }
            }
        }
    }

    #[cfg(target_os = "windows")]
    use std::os::windows::process::CommandExt;

    let mut cmd = Command::new("ffprobe");
    cmd.args(&[
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-show_entries",
        "stream=sample_rate",
        "-of",
        "csv=p=0",
        &path.to_string_lossy(),
    ]);
    #[cfg(target_os = "windows")]
    cmd.creation_flags(0x08000000);

    let mut dur = None;
    let mut sr = None;
    if let Ok(out) = cmd.output() {
        if out.status.success() {
            let s = String::from_utf8_lossy(&out.stdout);
            for part in s.split(|c| c == '\n' || c == '\r' || c == ',') {
                let part = part.trim();
                if part.is_empty() || part == "N/A" {
                    continue;
                }
                if part.contains('.') {
                    if let Ok(d) = part.parse::<f64>() {
                        dur = Some(d);
                    }
                } else {
                    if let Ok(s) = part.parse::<u32>() {
                        sr = Some(s);
                    }
                }
            }
        }
    }
    (dur, sr)
}
