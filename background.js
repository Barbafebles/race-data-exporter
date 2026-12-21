// Abre el panel lateral al pulsar el icono de la extensión.
chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);
  // Versiones anteriores permitían enviar el token a otra dirección.
  chrome.storage.local.remove(["baseUrl", "sr"]);
});
