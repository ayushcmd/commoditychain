export class ApiError extends Error {
  constructor(message: string, public status?: number) { super(message); this.name = "ApiError"; }
}

export async function requestBody<T>(url: string, init: RequestInit = {}, timeout = 45000,
  consume: (response: Response) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  init.signal?.addEventListener("abort", abort, { once: true });
  if (init.signal?.aborted) abort();
  const timer = setTimeout(abort, timeout);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
    if (!response.ok) {
      const message = response.status === 429 ? "Too many requests. Please try again later." :
        response.status === 422 ? "Invalid request. Check your inputs." :
        response.status === 503 ? "Service unavailable. It may be waking up or not configured." :
        "Request failed. Please try again.";
      throw new ApiError(`API ${response.status}: ${message}`, response.status);
    }
    return await consume(response);
  } catch (error) {
    if (controller.signal.aborted) throw new ApiError("Request cancelled or timed out. Please retry.");
    if (error instanceof ApiError) throw error;
    throw new ApiError("Network error or invalid response. Check the connection and retry.");
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener("abort", abort);
  }
}

export function requestJson<T>(url: string, init: RequestInit = {}, timeout = 45000): Promise<T> {
  return requestBody(url, init, timeout, async response => {
    if (!/^application\/(json|[\w.+-]+\+json)(?:\s*;|$)/i.test(response.headers.get("content-type") ?? ""))
      throw new ApiError("Unexpected response format. Please retry.");
    return await response.json() as T;
  });
}

export function requestExport(url: string, format: "csv" | "json", signal?: AbortSignal): Promise<Blob> {
  return requestBody(url, { signal }, 45000, async response => {
    const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (type !== (format === "csv" ? "text/csv" : "application/json"))
      throw new ApiError("Unexpected export format.");
    const body = await response.text();
    if (format === "json") {
      const value = JSON.parse(body);
      if (!value || typeof value.exported_at !== "string" ||
        !(Array.isArray(value.commodities) || (typeof value.commodity === "string" && Array.isArray(value.history))))
        throw new ApiError("Invalid export data.");
    } else if (!/^(id,name,ticker,price,|date,price,currency,commodity,unit,)/.test(body)) {
      throw new ApiError("Invalid CSV export.");
    }
    return new Blob([body], { type });
  });
}
