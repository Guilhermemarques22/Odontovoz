/* Clique no aviso "pacientes para acompanhar hoje": abre (ou traz para frente) o app na tela Hoje. */
self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  const destino = new URL('./#/hoje', self.registration.scope).href;
  evento.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((janelas) => {
      for (const j of janelas) {
        if (j.url.startsWith(self.registration.scope) && !j.url.includes('/o/') && 'focus' in j) {
          j.navigate(destino);
          return j.focus();
        }
      }
      return self.clients.openWindow(destino);
    }),
  );
});
