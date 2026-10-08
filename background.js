// Abre el panel lateral al pulsar el icono de la extensión.
chrome.runtime.onInstalled.addListener(async () => {
  try {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  } catch {
    // Navegadores sin setPanelBehavior: se usa el onClicked de abajo.
  }
});

chrome.action.onClicked.addListener(async (tab) => {
  try {
    await chrome.sidePanel.open({ tabId: tab.id });
  } catch {
    // El panel ya está abierto o no hay pestaña válida.
  }
});
