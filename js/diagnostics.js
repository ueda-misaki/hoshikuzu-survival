"use strict";

{
  const errors = Hoshikuzu.errors = {entries:[], count:0, nonFatal:0, fatal:false};
  function recordError(type, reason, fatal = false) {
    let message;
    try {
      message = String(type === "unhandledrejection" && reason instanceof Error ? reason.message : reason);
    } catch { message = "(文字列化できないエラー)"; }
    errors.count++;
    if (!fatal) errors.nonFatal++;
    errors.entries.push({time:new Date().toISOString(),type,message});
    if (errors.entries.length > 20) errors.entries.shift();
    if (fatal) {
      errors.fatal = true;
      const banner = document.getElementById("error");
      banner.textContent = `エラーが発生しました。 ${message}`;
      banner.hidden = false;
      const report = Hoshikuzu.gameplay?.hud?.report;
      if (report) {
        const summary = report.text.split("致命的エラーなし")[0];
        report.setText(summary+`致命的エラーあり：${message}`).setVisible(true);
      }
    }
  }

  Hoshikuzu.recordError = recordError;
  const prebootErrors = window.__prebootErrors;
  if (prebootErrors) {
    for (const {message} of prebootErrors) recordError("preboot",message);
    prebootErrors.length = 0;
  }
  Hoshikuzu.encounterStatus = (world,status = {}) => {
    status.warning = Hoshikuzu.bossEntering(world);
    status.boss = Boolean(world.boss?.active && !status.warning);
    status.rush = world.time < world.rushEnd;
    return status;
  };

  window.addEventListener("error",event => {
    const script = event.target instanceof HTMLScriptElement;
    recordError(script ? "boot" : "error",event.message || event.target?.getAttribute?.("src") || "読み込みエラー",script && !Hoshikuzu.gameplay);
  },true);
  window.addEventListener("unhandledrejection",event => recordError("unhandledrejection",event.reason));
}
