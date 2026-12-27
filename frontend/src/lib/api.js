export const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
let csrf;
export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}
export async function api(path, options = {}) {
  const { management, ...rest } = options;
  const method = rest.method || "GET";
  const multipart = typeof FormData !== "undefined" && rest.body instanceof FormData;
  const mutating = !["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase());
  // Establish one session before concurrent metadata requests can issue competing cookies.
  if (!csrf)
    csrf = fetch(`${API}/sanctum/csrf-cookie`, {
      credentials: "include",
    })
      .then((r) => {
        if (!r.ok) throw new Error("Unable to initialize secure session.");
      })
      .catch((e) => {
        csrf = null;
        throw e;
      });
  await csrf;
  const xsrf =
    typeof document === "undefined"
      ? ""
      : decodeURIComponent(
          document.cookie
            .split("; ")
            .find((x) => x.startsWith("XSRF-TOKEN="))
            ?.split("=")
            .slice(1)
            .join("=") || "",
        );
  const response = await fetch(`${API}/api/v1/${path}`, {
    ...rest,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...(rest.body !== undefined && !multipart ? { "Content-Type": "application/json" } : {}),
      ...(mutating ? { "X-Requested-With": "XMLHttpRequest" } : {}),
      ...(mutating && xsrf
        ? {
            "X-XSRF-TOKEN": xsrf,
          }
        : {}),
      ...(management
        ? {
            "X-Management-Token": management,
          }
        : {}),
      ...rest.headers,
    },
    body: rest.body === undefined ? undefined : multipart ? rest.body : JSON.stringify(rest.body),
  });
  const data =
    response.status === 204
      ? null
      : await response.json().catch(() => ({
          message: "Unexpected server response.",
        }));
  if (!response.ok) {
    if (response.status === 419) csrf = null;
    throw new ApiError(
      data?.message || "Request failed.",
      response.status,
      data,
    );
  }
  return data;
}
export function bytes(value = 0) {
  if (value < 1024) return `${value} B`;
  const i = Math.min(Math.floor(Math.log(value) / Math.log(1024)), 3);
  return `${(value / 1024 ** i).toFixed(i === 3 ? 2 : 1)} ${["B", "KiB", "MiB", "GiB"][i]}`;
}
