import { useState } from "react";
import { usePreferences } from "../lib/preferences";
import { applyUpdate, snoozeUpdate, useUpdateAvailable } from "../lib/sw-updates";
import { LogoMark } from "./Logo";

// Corner notice when a new release of the site has downloaded in the background.
// It never takes focus, so it is announced politely instead of as an alert dialog.
export default function UpdatePrompt() {
  const { t } = usePreferences();
  const available = useUpdateAvailable();
  const [updating, setUpdating] = useState(false);
  if (!available) return null;
  return <aside className="update-prompt" aria-labelledby="update-prompt-title" aria-describedby="update-prompt-text">
    <LogoMark size={28} className="update-prompt__mark" />
    <div className="update-prompt__body" role="status">
      <p id="update-prompt-title" className="update-prompt__title">{t("A new version of MuseBooks is ready")}</p>
      <p id="update-prompt-text" className="update-prompt__text">{t("Update now to get the latest catalog features and fixes.")}</p>
    </div>
    <div className="update-prompt__actions">
      <button type="button" className="button" aria-busy={updating || undefined} aria-disabled={updating || undefined}
        onClick={() => { if (updating) return; setUpdating(true); applyUpdate(); }}>{t(updating ? "Updating…" : "Update")}</button>
      {!updating && <button type="button" className="button button--ghost" onClick={snoozeUpdate}>{t("Later")}</button>}
    </div>
  </aside>;
}
