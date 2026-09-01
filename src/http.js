/**
 * Stand-in for `requests`.
 *
 * Exported as a mutable object rather than a bare function so tests can swap
 * `http.get` the way the Python suite patches `toapi.api.requests.get`.
 */

export const http = {
  /** Mirrors `requests.get(url)`: the body is exposed as raw bytes on `.content`. */
  async get(url, options = {}) {
    const response = await fetch(url, options);
    const content = Buffer.from(await response.arrayBuffer());
    return {
      content,
      status: response.status,
      url: response.url,
      headers: response.headers,
    };
  },
};
