use crate::{
  constants::CONVERSION_PROGRESS_EVENT,
  formats::{get_file_ext, is_ffmpeg_image_ext, is_image_ext, is_video_ext},
  images::run_convert_image_magick,
  models::{self, JobUpdate, QueueState, SlideshowRequest},
  paths::{canonical_existing_file, validate_output},
  tools::{append_stderr_tail, ffmpeg_failure_message, tool_command},
};
use std::path::{Path, PathBuf};
use tauri::{Emitter, State};
use tauri_plugin_shell::process::CommandEvent;
use uuid::Uuid;

pub(crate) fn slideshow_dimensions(resolution: &str) -> Result<Option<(u32, u32)>, String> {
  match resolution {
    "720p" => Ok(Some((1280, 720))),
    "1080p" => Ok(Some((1920, 1080))),
    "4k" => Ok(Some((3840, 2160))),
    "match-image" => Ok(None),
    _ => Err("Risoluzione slideshow non valida".into()),
  }
}

fn validate_slideshow_input(path: &Path) -> Result<(), String> {
  let extension = get_file_ext(path);
  if is_image_ext(&extension) || is_video_ext(&extension) {
    return Ok(());
  }
  let filename = path.file_name().and_then(|name| name.to_str()).unwrap_or("file");
  Err(format!(
    "Il file selezionato non è un'immagine o un video supportato: {filename}"
  ))
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SlideshowFileInfo {
  path: String,
  size_bytes: u64,
}

#[tauri::command]
pub(crate) fn get_slideshow_file_info(paths: Vec<String>) -> Result<Vec<SlideshowFileInfo>, String> {
  paths
    .into_iter()
    .map(|path| {
      let input = canonical_existing_file(&path)?;
      validate_slideshow_input(&input)?;
      let size_bytes = std::fs::metadata(&input)
        .map_err(|_| "Impossibile leggere la dimensione del file".to_owned())?
        .len();
      Ok(SlideshowFileInfo {path, size_bytes})
    })
    .collect()
}

pub(crate) fn slideshow_output_path(
  first_file: &Path,
  requested_name: &str,
) -> Result<PathBuf, String> {
  let parent = first_file.parent().ok_or("Cartella file non valida")?;
  let requested_name = requested_name.trim();
  let generated_name = if requested_name.is_empty() {
    format!(
      "{}-slideshow",
      first_file
        .file_stem()
        .and_then(|stem| stem.to_str())
        .unwrap_or("slideshow")
    )
  } else {
    requested_name.to_owned()
  };
  let name = if generated_name.to_ascii_lowercase().ends_with(".mp4") {
    &generated_name[..generated_name.len() - 4]
  } else {
    &generated_name
  };

  if name.is_empty() || name == "." || name == ".." || name.len() > 240 {
    return Err("Inserisci un nome video valido (massimo 240 byte)".into());
  }
  if name.chars().any(|character| {
    character.is_control()
      || matches!(
           character,
           '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|'
        )
  }) || name.ends_with('.')
  {
    return Err("Il nome del video contiene caratteri non validi".into());
  }

  let windows_device_name = name.split('.').next().unwrap_or(name).to_ascii_uppercase();
  if matches!(windows_device_name.as_str(), "CON" | "PRN" | "AUX" | "NUL")
    || (1..=9).any(|number| {
    windows_device_name == format!("COM{number}")
      || windows_device_name == format!("LPT{number}")
  })
  {
    return Err("Questo nome non può essere usato come file video".into());
  }

  Ok(parent.join(format!("{name}.mp4")))
}

struct TemporaryDirectory(PathBuf);

impl Drop for TemporaryDirectory {
  fn drop(&mut self) {
    let _ = std::fs::remove_dir_all(&self.0);
  }
}

struct TemporaryFile(PathBuf);

impl Drop for TemporaryFile {
  fn drop(&mut self) {
    let _ = std::fs::remove_file(&self.0);
  }
}

pub(crate) fn publish_slideshow_file(temporary: &Path, output: &Path) -> Result<(), String> {
  match std::fs::hard_link(temporary, output) {
    Ok(()) => Ok(()),
    Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {
      Err("Il file di destinazione esiste già".into())
    }
    Err(_) => {
      let mut source = std::fs::File::open(temporary)
        .map_err(|error| format!("Apertura del video temporaneo non riuscita: {error}"))?;
      let mut destination = std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(output)
        .map_err(|error| {
          format!("Creazione del video di destinazione non riuscita: {error}")
        })?;
      if let Err(error) =
        std::io::copy(&mut source, &mut destination).and_then(|_| destination.sync_all())
      {
        let _ = std::fs::remove_file(output);
        return Err(format!("Scrittura del video non riuscita: {error}"));
      }
      Ok(())
    }
  }
}

#[tauri::command]
pub(crate) async fn enqueue_slideshow(
  app: tauri::AppHandle,
  state: State<'_, QueueState>,
  request: SlideshowRequest,
) -> Result<String, String> {
  if request.file_paths.is_empty() {
    return Err("Seleziona almeno un file multimediale per creare lo slideshow".into());
  }
  if !request.seconds_per_slide.is_finite()
    || !(1.0..=30.0).contains(&request.seconds_per_slide)
    || (request.seconds_per_slide * 2.0).fract().abs() > 0.0001
  {
    return Err(
      "La durata di ogni immagine deve essere da 1 a 30 secondi, a incrementi di 0,5".into(),
    );
  }
  let dimensions = slideshow_dimensions(&request.resolution)?;
  let inputs = request
    .file_paths
    .iter()
    .map(|path| canonical_existing_file(path))
    .collect::<Result<Vec<_>, _>>()?;
  for input in &inputs {
    validate_slideshow_input(input)?;
  }
  let first_input = inputs
    .first()
    .ok_or("Seleziona almeno un file multimediale per creare lo slideshow")?;
  let requested_output = slideshow_output_path(first_input, &request.output_name)?;
  let output = validate_output(
    &requested_output.to_string_lossy(),
    "mp4",
    request.auto_rename_outputs,
  )?;
  let _queue_permit = state.queue_limit.clone().try_acquire_owned().map_err(|_| {
    format!("Coda piena: sono presenti già {} job in attesa o in esecuzione. Riprova tra poco.", crate::constants::MAX_QUEUE_SIZE)
  })?;
  let seconds_per_slide = request.seconds_per_slide;
  let id = Uuid::new_v4().to_string();
  let semaphore = state.slots.clone();
  let task_id = id.clone();
  tauri::async_runtime::spawn(async move {
    let _permit = match semaphore.acquire_owned().await {
      Ok(permit) => permit,
      Err(_) => return,
    };
    let _ = app.emit(
      CONVERSION_PROGRESS_EVENT,
      JobUpdate {
        id: task_id.clone(),
        status: "running".into(),
        progress: 0,
        output_path: None,
        error: None,
      },
    );
    let result = run_slideshow(
      &app,
      &task_id,
      &inputs,
      &output,
      dimensions,
      seconds_per_slide,
    )
      .await;
    let update = match result {
      Ok(()) => JobUpdate {
        id: task_id,
        status: "completed".into(),
        progress: 100,
        output_path: Some(output.to_string_lossy().into_owned()),
        error: None,
      },
      Err(error) => JobUpdate {
        id: task_id,
        status: "failed".into(),
        progress: 0,
        output_path: None,
        error: Some(error),
      },
    };
    models::emit_job_update(&app, CONVERSION_PROGRESS_EVENT, update);
  });
  Ok(id)
}

pub(crate) async fn probe_media_dimensions(
  app: &tauri::AppHandle,
  input: &Path,
) -> Result<(u32, u32), String> {
  let output = tool_command(app, "ffprobe")
    .args([
      "-v",
      "error",
      "-select_streams",
      "v:0",
      "-show_entries",
      "stream=width,height",
      "-of",
      "csv=s=x:p=0",
    ])
    .arg(input.as_os_str())
    .output()
    .await
    .map_err(|error| format!("Avvio ffprobe non riuscito: {error}"))?;
  if !output.status.success() {
    let details = String::from_utf8_lossy(&output.stderr).trim().to_owned();
    return Err(if details.is_empty() {
      "Impossibile leggere le dimensioni della prima slide".into()
    } else {
      format!("Impossibile leggere le dimensioni della prima slide: {details}")
    });
  }

  let dimensions = String::from_utf8_lossy(&output.stdout);
  let (width, height) = dimensions
    .trim()
    .split_once('x')
    .ok_or("Dimensioni della prima slide non valide")?;
  let width = width
    .parse::<u32>()
    .map_err(|_| "Larghezza non valida")?;
  let height = height
    .parse::<u32>()
    .map_err(|_| "Altezza non valida")?;
  if width < 2 || height < 2 || width > 16_384 || height > 16_384 {
    return Err("Le dimensioni della prima slide non sono supportate".into());
  }
  // H.264 with yuv420p requires even dimensions.
  Ok((
    width.saturating_add(width % 2),
    height.saturating_add(height % 2),
  ))
}

fn parse_video_duration(probe_output: &str) -> Result<f64, String> {
  let probe: serde_json::Value = serde_json::from_str(probe_output)
    .map_err(|_| "Informazioni sulla durata del video non valide".to_owned())?;
  let duration = probe
    .pointer("/streams/0/duration")
    .and_then(|value| {
      value
        .as_str()
        .and_then(|text| text.parse::<f64>().ok())
        .or_else(|| value.as_f64())
    })
    .or_else(|| {
      probe.pointer("/format/duration").and_then(|value| {
        value
          .as_str()
          .and_then(|text| text.parse::<f64>().ok())
          .or_else(|| value.as_f64())
      })
    })
    .filter(|duration| duration.is_finite() && *duration > 0.0)
    .ok_or("Impossibile leggere la durata del video")?;
  Ok(duration)
}

async fn probe_video_duration(app: &tauri::AppHandle, input: &Path) -> Result<f64, String> {
  let output = tool_command(app, "ffprobe")
    .args([
      "-v",
      "error",
      "-select_streams",
      "v:0",
      "-show_entries",
      "stream=duration:format=duration",
      "-of",
      "json",
    ])
    .arg(input.as_os_str())
    .output()
    .await
    .map_err(|error| format!("Avvio ffprobe non riuscito: {error}"))?;
  if !output.status.success() {
    let details = String::from_utf8_lossy(&output.stderr).trim().to_owned();
    return Err(if details.is_empty() {
      "Impossibile leggere la durata del video".into()
    } else {
      format!("Impossibile leggere la durata del video: {details}")
    });
  }
  parse_video_duration(&String::from_utf8_lossy(&output.stdout))
}

struct SlideshowInput {
  path: PathBuf,
  is_video: bool,
  duration: f64,
}

pub(crate) async fn run_slideshow(
  app: &tauri::AppHandle,
  id: &str,
  inputs: &[PathBuf],
  output: &Path,
  requested_dimensions: Option<(u32, u32)>,
  seconds_per_slide: f64,
) -> Result<(), String> {
  let mut temporary_directory: Option<TemporaryDirectory> = None;
  let mut slideshow_inputs = Vec::with_capacity(inputs.len());
  for (index, input) in inputs.iter().enumerate() {
    let extension = get_file_ext(input);
    let is_video = is_video_ext(&extension);
    let duration = if is_video {
      probe_video_duration(app, input).await?
    } else {
      seconds_per_slide
    };
    let path = if is_video || (is_ffmpeg_image_ext(&extension) && extension != "gif") {
      input.clone()
    } else {
      if temporary_directory.is_none() {
        let path = std::env::temp_dir().join(format!("biolaris-slideshow-{}", Uuid::new_v4()));
        std::fs::create_dir(&path)
          .map_err(|error| format!("Creazione cartella temporanea non riuscita: {error}"))?;
        temporary_directory = Some(TemporaryDirectory(path));
      }
      let temp_dir = temporary_directory
        .as_ref()
        .ok_or("Cartella temporanea non disponibile")?;
      let converted = temp_dir.0.join(format!("slide-{index}.png"));
      run_convert_image_magick(app, input, &converted, "png", 100, true).await?;
      converted
    };
    slideshow_inputs.push(SlideshowInput {
      path,
      is_video,
      duration,
    });
  }

  let (width, height) = match requested_dimensions {
    Some(dimensions) => dimensions,
    None => {
      probe_media_dimensions(
        app,
        slideshow_inputs
          .first()
          .ok_or("Seleziona almeno un file multimediale")?
          .path
          .as_path(),
      )
        .await?
    }
  };
  let mut args = vec!["-hide_banner".to_owned(), "-n".to_owned()];
  for input in &slideshow_inputs {
    if input.is_video {
      args.extend(["-i".into(), input.path.to_string_lossy().into_owned()]);
    } else {
      args.extend([
        "-f".into(),
        "image2".into(),
        "-loop".into(),
        "1".into(),
        "-pattern_type".into(),
        "none".into(),
        "-framerate".into(),
        "30".into(),
        "-t".into(),
        format!("{:.1}", input.duration),
        "-i".into(),
        input.path.to_string_lossy().into_owned(),
      ]);
    }
  }

  let mut filters = Vec::with_capacity(slideshow_inputs.len() + 1);
  let mut concat_inputs = String::new();
  for (index, input) in slideshow_inputs.iter().enumerate() {
    let label = format!("slide{index}");
    let stream = if input.is_video {
      format!("[{index}:v:0]")
    } else {
      format!("[{index}:v]")
    };
    let trim = if input.is_video {
      format!("trim=duration={:.6},setpts=PTS-STARTPTS,", input.duration)
    } else {
      "setpts=PTS-STARTPTS,".to_owned()
    };
    filters.push(format!(
      "{stream}{trim}scale={width}:{height}:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos,pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=30,format=yuv420p,setpts=PTS-STARTPTS[{label}]"
    ));
    concat_inputs.push_str(&format!("[{label}]"));
  }
  filters.push(format!(
    "{concat_inputs}concat=n={}:v=1:a=0[outv]",
    slideshow_inputs.len()
  ));
  let filter_graph = filters.join(";");
  let total_duration = slideshow_inputs.iter().map(|input| input.duration).sum::<f64>();
  let temporary_output =
    TemporaryFile(output.with_file_name(format!(".biolaris-slideshow-{}.mp4", Uuid::new_v4())));
  args.extend([
    "-filter_complex".into(),
    filter_graph,
    "-map".into(),
    "[outv]".into(),
    "-r".into(),
    "30".into(),
    "-t".into(),
    format!("{total_duration:.6}"),
    "-c:v".into(),
    "libx264".into(),
    "-preset".into(),
    "medium".into(),
    "-crf".into(),
    "18".into(),
    "-pix_fmt".into(),
    "yuv420p".into(),
    "-movflags".into(),
    "+faststart".into(),
    "-progress".into(),
    "pipe:1".into(),
    "-nostats".into(),
    temporary_output.0.to_string_lossy().into_owned(),
  ]);

  let (mut events, _child) = tool_command(app, "ffmpeg")
    .args(args)
    .spawn()
    .map_err(|error| format!("Avvio ffmpeg non riuscito: {error}"))?;
  let mut exit_code = None;
  let mut stderr_tail = Vec::new();
  let mut stdout_pending = Vec::new();
  let mut last_progress = 0u8;
  while let Some(event) = events.recv().await {
    match event {
      CommandEvent::Stdout(bytes) => {
        stdout_pending.extend_from_slice(&bytes);
        while let Some(newline) = stdout_pending.iter().position(|byte| *byte == b'\n') {
          let line: Vec<u8> = stdout_pending.drain(..=newline).collect();
          let value = String::from_utf8_lossy(&line);
          if let Some(microseconds) = value
            .trim()
            .strip_prefix("out_time_us=")
            .and_then(|time| time.parse::<u64>().ok())
          {
            let ratio =
              (microseconds as f64 / (total_duration * 1_000_000.0)).clamp(0.0, 0.99);
            let progress = (ratio * 100.0).round() as u8;
            if progress > last_progress {
              last_progress = progress;
              let _ = app.emit(
                CONVERSION_PROGRESS_EVENT,
                JobUpdate {
                  id: id.to_owned(),
                  status: "running".into(),
                  progress,
                  output_path: None,
                  error: None,
                },
              );
            }
          }
        }
      }
      CommandEvent::Stderr(bytes) => append_stderr_tail(&mut stderr_tail, &bytes),
      CommandEvent::Terminated(payload) => exit_code = payload.code,
      CommandEvent::Error(error) => append_stderr_tail(&mut stderr_tail, error.as_bytes()),
      _ => {}
    }
  }
  if exit_code == Some(0) {
    publish_slideshow_file(&temporary_output.0, output)
  } else {
    Err(ffmpeg_failure_message(exit_code, &stderr_tail))
  }
}

#[cfg(test)]
mod tests {
  use super::{get_slideshow_file_info, parse_video_duration};

  #[test]
  fn reads_video_stream_duration() {
    let output = r#"{"streams":[{"duration":"12.5"}],"format":{"duration":"13.0"}}"#;

    assert_eq!(parse_video_duration(output), Ok(12.5));
  }

  #[test]
  fn falls_back_to_container_duration_when_stream_duration_is_unavailable() {
    let output = r#"{"streams":[{"duration":"N/A"}],"format":{"duration":"8.25"}}"#;

    assert_eq!(parse_video_duration(output), Ok(8.25));
  }

  #[test]
  fn rejects_missing_or_invalid_video_durations() {
    assert!(parse_video_duration(r#"{"format":{"duration":"N/A"}}"#).is_err());
    assert!(parse_video_duration("not json").is_err());
  }

  #[test]
  fn returns_file_sizes_for_supported_media() {
    let directory = tempfile::tempdir().unwrap();
    let path = directory.path().join("clip.mp4");
    std::fs::write(&path, [0; 17]).unwrap();

    let info = get_slideshow_file_info(vec![path.to_string_lossy().into_owned()]).unwrap();

    assert_eq!(info[0].size_bytes, 17);
  }

  #[test]
  fn rejects_unsupported_file_types_when_reading_metadata() {
    let directory = tempfile::tempdir().unwrap();
    let path = directory.path().join("notes.txt");
    std::fs::write(&path, "not media").unwrap();

    assert!(get_slideshow_file_info(vec![path.to_string_lossy().into_owned()]).is_err());
  }
}
