chrome.storage.local.get("pendingReport").then(({ pendingReport }) => {
    if (!pendingReport) { document.body.innerHTML = "<p style='font:15px Inter,sans-serif;padding:24px'>No report waiting. Generate one from the Notes panel.</p>"; return; }
    // Extension pages block inline scripts, so swap the document in and wire the button here.
    const doc = new DOMParser().parseFromString(pendingReport, "text/html");
    document.title = doc.title;
    document.head.innerHTML = doc.head.innerHTML;
    document.body.innerHTML = doc.body.innerHTML;
    document.body.style.margin = "";
    document.getElementById("printBtn")?.addEventListener("click", () => window.print());
  });
