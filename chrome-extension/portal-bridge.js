"use strict";

(function () {
  if (window.__APPLYPULSE_PORTAL_BRIDGE__) return;
  window.__APPLYPULSE_PORTAL_BRIDGE__ = true;

  function announceReady() {
    window.postMessage(
      { source: "applypulse-extension", type: "APPLYPULSE_EXTENSION_READY", version: "1.1.0" },
      window.location.origin
    );
  }

  announceReady();
  setTimeout(announceReady, 800);

  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data || event.data.source !== "applypulse-webapp") {
      return;
    }

    if (event.data.type === "APPLYPULSE_PING_EXTENSION") {
      announceReady();
      return;
    }

    if (
      event.data.type === "APPLYPULSE_SYNC_PROFILE" ||
      event.data.type === "APPLYPULSE_SWARM_LAUNCH"
    ) {
      chrome.runtime.sendMessage(event.data, (resp) => {
        window.postMessage(
          {
            source: "applypulse-extension",
            type: `${event.data.type}_ACK`,
            requestId: event.data.requestId,
            result: resp || { ok: true },
          },
          window.location.origin
        );
      });
    }
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (message && message.type === "APPLYPULSE_RELAY_CONFIRMED") {
      window.postMessage(
        {
          source: "applypulse-extension",
          type: "APPLYPULSE_EXT_CONFIRMED",
          jobMeta: message.jobMeta || {},
        },
        window.location.origin
      );
    }
    if (message && message.type === "APPLYPULSE_RELAY_LINKEDIN_SYNC") {
      window.postMessage(
        {
          source: "applypulse-extension",
          type: "APPLYPULSE_LINKEDIN_SYNC_DATA",
          payload: message.payload || {},
        },
        window.location.origin
      );
    }
  });
})();
