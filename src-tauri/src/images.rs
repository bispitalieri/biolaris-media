use crate::{
  models::CropRequest,
  tools::{append_stderr_tail, tool_command},
};
use std::{
  fs::OpenOptions,
  io::{Read, Write},
  path::Path,
};
use tauri_plugin_shell::process::CommandEvent;
use uuid::Uuid;

const MAX_SVG_INPUT_BYTES: u64 = 32 * 1024 * 1024;

pub(crate) fn save_background_png(output: &Path, bytes: &[u8]) -> Result<(), String> {
  let png_signature = b"\x89PNG\r\n\x1a\n";
  if bytes.get(..8) != Some(png_signature) || bytes.get(12..16) != Some(b"IHDR") || bytes.len() < 24 {
    return Err(crate::t!("images.invalid_png"));
  }
  let width = u32::from_be_bytes([bytes[16], bytes[17], bytes[18], bytes[19]]);
  let height = u32::from_be_bytes([bytes[20], bytes[21], bytes[22], bytes[23]]);
  let pixels = u64::from(width) * u64::from(height);
  if width == 0 || height == 0 || pixels > 100_000_000 {
    return Err(crate::t!("images.png_dimensions_invalid"));
  }

  if output.file_name().is_none() {
    return Err(crate::t!("paths.invalid_output_filename"));
  }
  let temporary = output.with_file_name(format!(".buvexa-{}.tmp", uuid::Uuid::new_v4()));
  let result = (|| {
    let mut file = OpenOptions::new().write(true).create_new(true).open(&temporary)
      .map_err(|error| crate::t!("images.png_temp_create_failed", error = error.to_string()))?;
    file.write_all(bytes).map_err(|error| crate::t!("images.png_write_failed", error = error.to_string()))?;
    file.sync_all().map_err(|error| crate::t!("images.png_sync_failed", error = error.to_string()))?;
    std::fs::rename(&temporary, output).map_err(|error| crate::t!("images.png_save_failed", error = error.to_string()))
  })();
  if result.is_err() { let _ = std::fs::remove_file(&temporary); }
  result
}

pub(crate) async fn run_crop_image_magick(
  app: &tauri::AppHandle,
  input: &Path,
  output: &Path,
  request: &CropRequest,
) -> Result<(), String> {
  let args = vec![
    input.to_string_lossy().into_owned(),
    "-auto-orient".into(),
    "-crop".into(),
    format!(
      "{}x{}+{}+{}",
      request.width, request.height, request.x, request.y
    ),
    "+repage".into(),
    output.to_string_lossy().into_owned(),
  ];
  if try_run_magick(app, args).await? {
    Ok(())
  } else {
    Err(crate::t!("images.no_converter"))
  }
}

async fn try_run_magick(app: &tauri::AppHandle, args: Vec<String>) -> Result<bool, String> {
  let mut diagnostics = Vec::new();
  match tool_command(app, "magick").args(args).spawn() {
    Ok((mut rx, _child)) => {
      let mut exit_code = None;
      let mut stderr_tail = Vec::new();
      while let Some(event) = rx.recv().await {
        match event {
          CommandEvent::Stderr(bytes) => append_stderr_tail(&mut stderr_tail, &bytes),
          CommandEvent::Terminated(payload) => exit_code = payload.code,
          CommandEvent::Error(error) => diagnostics.push(format!("magick: {error}")),
          _ => {}
        }
      }
      if exit_code == Some(0) {
        return Ok(true);
      }

      let details = String::from_utf8_lossy(&stderr_tail).trim().to_owned();
      if !details.is_empty() {
        diagnostics.push(format!("magick: {details}"));
      } else if let Some(code) = exit_code {
        diagnostics.push(format!("magick è terminato con codice {code}"));
      }
    }
    Err(error) => diagnostics.push(format!("magick: {error}")),
  }

  if diagnostics.is_empty() {
    Ok(false)
  } else {
    Err(crate::t!("images.convert_failed", diagnostics = diagnostics.join("; \n")))
  }
}

pub(crate) async fn run_convert_image_magick(
  app: &tauri::AppHandle,
  input: &Path,
  output: &Path,
  out_ext: &str,
  quality: u8,
  preserve_metadata: bool,
) -> Result<(), String> {
  let input_text = input.to_string_lossy().into_owned();
  let output_text = output.to_string_lossy().into_owned();
  if out_ext == "ico" {
    let temporary_png = temporary_image_path(output, "png")?;
    let temporary_ico = temporary_image_path(output, "ico")?;

    let result = async {
      if is_svg_input(input) {
        let input_path = input.to_path_buf();
        let png_path = temporary_png.clone();
        tauri::async_runtime::spawn_blocking(move || rasterize_svg_for_ico(&input_path, &png_path))
          .await
          .map_err(|error| image_conversion_error(error.to_string()))??;
      } else {
        let args = image_magick_conversion_args(
          &input_text,
          &temporary_png.to_string_lossy(),
          out_ext,
          quality,
          preserve_metadata,
        );
        if !try_run_magick(app, args).await? {
          return Err(crate::t!("images.no_converter"));
        }
      }
      write_ico_from_png(&temporary_png, &temporary_ico)?;
      std::fs::hard_link(&temporary_ico, output)
        .map_err(|error| image_conversion_error(error.to_string()))?;
      Ok(())
    }
    .await;

    let _ = std::fs::remove_file(temporary_png);
    let _ = std::fs::remove_file(temporary_ico);
    return result;
  }

  let args = image_magick_conversion_args(
    &input_text,
    &output_text,
    out_ext,
    quality,
    preserve_metadata,
  );

  if try_run_magick(app, args).await? {
    return Ok(());
  }
  Err(crate::t!("images.no_converter"))
}

fn image_magick_conversion_args(
  input_text: &str,
  output_text: &str,
  out_ext: &str,
  quality: u8,
  preserve_metadata: bool,
) -> Vec<String> {
  let q = quality.clamp(1, 100);

  // Try ImageMagick first for all image-like formats (especially RAW, HEIC, etc.)
  let mut args = Vec::new();
  if is_svg_input(Path::new(input_text)) {
    // SVG rendering options must be set before ImageMagick reads the vector input.
    args.extend([
      "-background".into(),
      "none".into(),
      "-density".into(),
      "96".into(),
    ]);
  }
  args.push(input_text.into());
  if out_ext == "ico" {
    args.extend(["-resize".into(), "256x256>".into()]);
  }
  if !preserve_metadata {
    args.push("-strip".into());
  }
  // Quality setting varies by format
  match out_ext {
    "jpg" | "jpeg" => args.extend(["-quality".into(), q.to_string()]),
    "webp" => args.extend(["-quality".into(), q.to_string()]),
    "avif" => args.extend(["-quality".into(), q.to_string()]),
    "png" => {
      // For PNG, use compression level
      let comp = ((100 - q) * 9 / 100).min(9);
      args.extend(["-quality".into(), format!("{}00", comp)]);
    }
    "tif" | "tiff" => args.extend(["-compress".into(), "lzw".into()]),
    "ico" => {}
    _ => args.extend(["-quality".into(), q.to_string()]),
  }
  args.push(output_text.into());
  args
}

fn is_svg_input(input: &Path) -> bool {
  input
    .extension()
    .and_then(|extension| extension.to_str())
    .is_some_and(|extension| extension.eq_ignore_ascii_case("svg"))
}

fn temporary_image_path(output: &Path, extension: &str) -> Result<std::path::PathBuf, String> {
  let parent = output
    .parent()
    .ok_or_else(|| crate::t!("paths.invalid_output"))?;
  Ok(parent.join(format!(".buvexa-{}.{}", Uuid::new_v4(), extension)))
}

fn rasterize_svg_for_ico(input: &Path, output: &Path) -> Result<(), String> {
  let file = std::fs::File::open(input)
    .map_err(|error| image_conversion_error(error.to_string()))?;
  if file
    .metadata()
    .map_err(|error| image_conversion_error(error.to_string()))?
    .len()
    > MAX_SVG_INPUT_BYTES
  {
    return Err(svg_input_too_large_error());
  }
  let mut data = Vec::new();
  file
    .take(MAX_SVG_INPUT_BYTES + 1)
    .read_to_end(&mut data)
    .map_err(|error| image_conversion_error(error.to_string()))?;
  if data.len() as u64 > MAX_SVG_INPUT_BYTES {
    return Err(svg_input_too_large_error());
  }

  let options = resvg::usvg::Options::default();
  let font_resolver = resvg::usvg::FontdbResolver::system();
  let resolvers = resvg::usvg::Resolvers {
    image_href: resvg::usvg::ImageHrefResolver {
      resolve_data: resvg::usvg::ImageHrefResolver::default_data_resolver(),
      resolve_string: Box::new(|_, _, _| None),
    },
    font: &font_resolver,
  };
  let tree = resvg::usvg::Tree::from_data_nested(&data, &options, &resolvers)
    .map_err(|error| image_conversion_error(error.to_string()))?;
  let size = tree.size();
  let width = size.width();
  let height = size.height();
  if !width.is_finite() || !height.is_finite() || width <= 0.0 || height <= 0.0 {
    return Err(image_conversion_error("SVG dimensions are invalid".into()));
  }

  let scale = (256.0 / width).min(256.0 / height).min(1.0);
  let output_width = (width * scale).ceil().clamp(1.0, 256.0) as u32;
  let output_height = (height * scale).ceil().clamp(1.0, 256.0) as u32;
  let mut pixmap = resvg::tiny_skia::Pixmap::new(output_width, output_height)
    .ok_or_else(|| image_conversion_error("Unable to allocate SVG raster image".into()))?;
  resvg::render(
    &tree,
    resvg::tiny_skia::Transform::from_scale(scale, scale),
    &mut pixmap.as_mut(),
  );
  let png = pixmap
    .encode_png()
    .map_err(|error| image_conversion_error(error.to_string()))?;
  let mut file = OpenOptions::new()
    .write(true)
    .create_new(true)
    .open(output)
    .map_err(|error| image_conversion_error(error.to_string()))?;
  file
    .write_all(&png)
    .map_err(|error| image_conversion_error(error.to_string()))?;
  file
    .sync_all()
    .map_err(|error| image_conversion_error(error.to_string()))
}

fn write_ico_from_png(input: &Path, output: &Path) -> Result<(), String> {
  let image = image::open(input)
    .map_err(|error| image_conversion_error(error.to_string()))?
    .to_rgba8();
  if image.width() > 256 || image.height() > 256 {
    return Err(image_conversion_error(
      "ICO source dimensions exceed 256x256".into(),
    ));
  }

  let icon_image = ico::IconImage::from_rgba_data(image.width(), image.height(), image.into_raw());
  let entry = ico::IconDirEntry::encode(&icon_image)
    .map_err(|error| image_conversion_error(error.to_string()))?;
  let mut icon = ico::IconDir::new(ico::ResourceType::Icon);
  icon.add_entry(entry);

  let mut file = OpenOptions::new()
    .write(true)
    .create_new(true)
    .open(output)
    .map_err(|error| image_conversion_error(error.to_string()))?;
  icon
    .write(&mut file)
    .map_err(|error| image_conversion_error(error.to_string()))?;
  file
    .sync_all()
    .map_err(|error| image_conversion_error(error.to_string()))
}

fn image_conversion_error(diagnostics: String) -> String {
  crate::t!("images.convert_failed", diagnostics = diagnostics)
}

fn svg_input_too_large_error() -> String {
  image_conversion_error(crate::t!("images.svg_input_too_large"))
}

#[cfg(test)]
mod tests {
  use super::{
    image_magick_conversion_args, rasterize_svg_for_ico, write_ico_from_png,
  };
  use std::fs;
  use tempfile::TempDir;

  #[test]
  fn ico_conversion_limits_dimensions_to_icon_maximum() {
    let args = image_magick_conversion_args("input.png", "output.ico", "ico", 80, false);

    assert_eq!(args.get(1).map(String::as_str), Some("-resize"));
    assert_eq!(args.get(2).map(String::as_str), Some("256x256>"));
    assert!(args.iter().position(|arg| arg == "-strip").unwrap() > 2);
    assert_eq!(args.last().map(String::as_str), Some("output.ico"));
  }

  #[test]
  fn non_ico_conversion_does_not_resize_the_input() {
    let args = image_magick_conversion_args("input.png", "output.png", "png", 80, false);

    assert!(!args.iter().any(|arg| arg == "-resize"));
  }

  #[test]
  fn svg_conversion_sets_raster_options_before_reading_svg() {
    let args = image_magick_conversion_args("icon.svg", "icon.png", "png", 80, false);

    let prefix = args
      .iter()
      .take(5)
      .map(String::as_str)
      .collect::<Vec<_>>();
    assert_eq!(prefix, ["-background", "none", "-density", "96", "icon.svg"]);
    assert_eq!(args.last().map(String::as_str), Some("icon.png"));
  }

  #[test]
  fn svg_rasterizer_creates_bounded_png_for_ico_conversion() {
    let directory = TempDir::new().expect("temporary directory should be created");
    let svg_path = directory.path().join("icon.svg");
    let png_path = directory.path().join("icon.png");
    fs::write(
      &svg_path,
      r##"<svg xmlns="http://www.w3.org/2000/svg" width="512" height="128"><rect width="512" height="128" fill="#ff0000"/></svg>"##,
    )
    .expect("test SVG should be written");

    rasterize_svg_for_ico(&svg_path, &png_path).expect("SVG should rasterize");

    let raster = image::open(png_path).expect("rasterized PNG should be readable");
    assert_eq!((raster.width(), raster.height()), (256, 64));
    assert!(raster.to_rgba8().pixels().any(|pixel| pixel[3] > 0));
  }

  #[test]
  fn svg_rasterizer_rejects_oversized_input_without_creating_output() {
    let directory = TempDir::new().expect("temporary directory should be created");
    let svg_path = directory.path().join("large.svg");
    let png_path = directory.path().join("large.png");
    fs::File::create(&svg_path)
      .expect("test SVG should be created")
      .set_len(super::MAX_SVG_INPUT_BYTES + 1)
      .expect("test SVG should be oversized");

    assert!(rasterize_svg_for_ico(&svg_path, &png_path).is_err());
    assert!(!png_path.exists());
  }

  #[test]
  fn ico_writer_creates_a_non_empty_icon_file() {
    let directory = TempDir::new().expect("temporary directory should be created");
    let png_path = directory.path().join("source.png");
    let ico_path = directory.path().join("result.ico");
    let source = image::RgbaImage::from_raw(2, 1, vec![255, 0, 0, 255, 0, 255, 0, 255])
      .expect("test image should have valid pixel data");
    source.save(&png_path).expect("test PNG should be written");

    write_ico_from_png(&png_path, &ico_path).expect("ICO should be written");

    let bytes = fs::read(ico_path).expect("ICO should be readable");
    assert!(bytes.len() > 22);
    assert_eq!(&bytes[..4], &[0, 0, 1, 0]);
    assert_eq!(u16::from_le_bytes([bytes[4], bytes[5]]), 1);
  }
}
