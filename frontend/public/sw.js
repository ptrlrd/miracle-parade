const DEFAULT_PAGE = "/";
const SAME_SITE_PATH = /^\/(?![/\\])[^\\\u0000-\u001f]*$/;

function pageToOpen(url) {
  return typeof url === "string" && SAME_SITE_PATH.test(url) ? url : DEFAULT_PAGE;
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Miracle Parade", {
      body: data.body || "",
      icon: "https://cdn.miracleparade.com/icons/app-icon-192.png",
      badge: "https://cdn.miracleparade.com/icons/app-icon-192.png",
      tag: data.tag || "daily-reset",
      data: { url: pageToOpen(data.url) },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = pageToOpen(event.notification.data && event.notification.data.url);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if ("focus" in client) {
          client.navigate(url);
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
