import { API } from "./api.js";
export function validBlogAsset(id) { return typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id); }
export function blogAssetURL(id, preview = false) {
  return validBlogAsset(id) ? `${API.replace(/\/$/, "")}/api/v1/${preview ? "admin/blog/assets" : "blog/assets"}/${id}` : null;
}
