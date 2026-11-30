import https from "node:https";

// Talks to a Hue bridge on the local network. Its HTTPS certificate is signed
// by Philips rather than a public authority, so Node can't check it, and it
// isn't checked here.

const TIMEOUT = 10_000;

export class BridgeError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

// The bridge didn't answer at all: it's off, or has a new IP address
export class UnreachableError extends Error {}

function send(host, method, path, { key, body } = {}) {
  const data = body === undefined ? undefined : JSON.stringify(body);
  const headers = {};
  if (key) headers["hue-application-key"] = key;
  if (data) {
    headers["content-type"] = "application/json";
    headers["content-length"] = Buffer.byteLength(data);
  }

  return new Promise((resolve, reject) => {
    const request = https.request(
      { host, method, path, headers, rejectUnauthorized: false, timeout: TIMEOUT },
      (response) => {
        let text = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => (text += chunk));
        response.on("end", () => {
          let json;
          try {
            json = JSON.parse(text);
          } catch {
            json = undefined;
          }
          resolve({ status: response.statusCode, json });
        });
      }
    );
    request.on("timeout", () => request.destroy());
    request.on("error", () => reject(new UnreachableError(`Can't reach the Hue bridge at ${host}.`)));
    if (data) request.write(data);
    request.end();
  });
}

// Asks Philips which bridges are on this network. It's rate limited, so it can fail.
export async function discoverBridges() {
  const response = await fetch("https://discovery.meethue.com", { signal: AbortSignal.timeout(TIMEOUT) });
  if (!response.ok) throw new Error(`Philips' bridge finder answered ${response.status}.`);
  const bridges = await response.json();
  return bridges.map((bridge) => ({ id: bridge.id.toLowerCase(), host: bridge.internalipaddress }));
}

// Asks the bridge for an app key. Returns null until its button has been pressed.
export async function createKey(host, deviceName) {
  const { json } = await send(host, "POST", "/api", {
    body: { devicetype: `daily-color-hue#${deviceName}`, generateclientkey: true },
  });
  const [answer] = Array.isArray(json) ? json : [];
  if (answer?.success) return answer.success.username;
  if (answer?.error?.type === 101) return null;
  throw new BridgeError(answer?.error?.description ?? "The bridge didn't give an app key.");
}

export class Bridge {
  constructor(host, key) {
    this.host = host;
    this.key = key;
  }

  async call(method, resource, body) {
    const { status, json } = await send(this.host, method, `/clip/v2/resource/${resource}`, { key: this.key, body });
    if (status === 401 || status === 403) {
      throw new BridgeError(
        'The bridge doesn\'t accept the app key any more. Run "daily-color-hue setup" to get a new one.',
        status
      );
    }
    const errors = json?.errors?.map((error) => error.description) ?? [];
    if (status >= 400 || errors.length) {
      throw new BridgeError(errors.join(" ") || `The bridge answered ${status}.`, status);
    }
    return json.data;
  }

  get(resource) {
    return this.call("GET", resource);
  }

  post(resource, body) {
    return this.call("POST", resource, body);
  }

  put(resource, body) {
    return this.call("PUT", resource, body);
  }
}
