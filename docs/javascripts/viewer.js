(() => {
  const setFullscreen = (frame, enabled) => {
    frame.classList.toggle("is-fullscreen", enabled);
    const button = frame.querySelector("[data-board-viewer-fullscreen]");
    if (button) {
      button.setAttribute("aria-pressed", String(enabled));
      button.textContent = enabled ? "Exit full page" : "Full page";
    }
    const anyOpen =
      document.querySelector(".board-viewer-frame.is-fullscreen") !== null;
    document.body.classList.toggle("board-viewer-fullscreen-open", anyOpen);
  };

  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest("[data-board-viewer-fullscreen]");
    if (!button) return;
    const frame = button.closest(".board-viewer-frame");
    if (!frame) return;
    setFullscreen(frame, !frame.classList.contains("is-fullscreen"));
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const activeFrames = document.querySelectorAll(
      ".board-viewer-frame.is-fullscreen",
    );
    for (const frame of activeFrames) {
      setFullscreen(frame, false);
    }
  });
})();
