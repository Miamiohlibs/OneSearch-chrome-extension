// Reads the page selection, including text selected inside input/textarea fields.
export async function readSelection(tabId) {
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const el = document.activeElement;
        if (el && (el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && /^(text|search)$/i.test(el.type)))) {
          const v = el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0);
          if (v) return v;
        }
        return String(window.getSelection() || "");
      },
    });
    return (res && res.result) || "";
  } catch {
    return ""; // chrome:// pages, the Web Store, PDFs in the built-in viewer, etc.
  }
}
