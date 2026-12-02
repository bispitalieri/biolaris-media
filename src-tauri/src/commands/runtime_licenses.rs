use serde::{Deserialize, Serialize};

const INVENTORY_JSON: &str = include_str!("../../binaries/runtime-license-inventory.json");
const MAX_INVENTORY_BYTES: u64 = 1024 * 1024;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RuntimeLicenseInventory {
  schema_version: u32,
  entries: Vec<RuntimeLicenseEntry>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct RuntimeLicenseEntry {
  name: String,
  author: String,
  license: String,
  #[serde(default, skip_serializing_if = "Option::is_none")]
  dependency_of: Option<String>,
  #[serde(default, skip_serializing)]
  targets: Vec<String>,
}

#[tauri::command]
pub(crate) fn get_runtime_licenses() -> Result<Vec<RuntimeLicenseEntry>, String> {
  let target = crate::tools::binary_target_triple()
    .ok_or_else(|| "Runtime license information is not available for this platform.".to_string())?;
  if INVENTORY_JSON.len() as u64 > MAX_INVENTORY_BYTES {
    return Err("The runtime license inventory is too large.".to_string());
  }

  let inventory: RuntimeLicenseInventory = serde_json::from_str(INVENTORY_JSON)
    .map_err(|_| "The runtime license inventory is invalid.".to_string())?;
  if inventory.schema_version != 1 || inventory.entries.len() > 2000 {
    return Err("The runtime license inventory has an unsupported format.".to_string());
  }

  let mut entries = inventory.entries;
  if entries.iter().any(|entry| {
    entry.name.trim().is_empty()
      || entry.author.trim().is_empty()
      || entry.license.trim().is_empty()
      || entry.dependency_of.as_ref().is_some_and(|value| value.trim().is_empty())
  }) {
    return Err("The runtime license inventory contains an incomplete entry.".to_string());
  }

  entries.retain(|entry| {
    entry.targets.is_empty() || entry.targets.iter().any(|value| value.as_str() == target)
  });
  Ok(entries)
}
