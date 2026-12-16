import { createRoot } from "react-dom/client";
import { loadContent } from "../content/index.ts";
import { isConfigured } from "../loyalty/index.ts";
import "./app.css";
import { App } from "./App.tsx";
import { showBootFailure } from "./boot.ts";
import { browserStore, Device } from "./device.ts";

const root = document.getElementById("root"), content = loadContent();
if (!root || !content.ok) showBootFailure();
else {
  const { shop } = content.value, store = browserStore();
  const device = new Device(store, isConfigured(shop.loyalty, shop.loyaltyEnabled));
  // A text that cannot be shown throws (CONTRACTS 0.10 a); React then takes the whole app away.
  createRoot(root, { onUncaughtError: showBootFailure }).render(<App content={content.value} device={device} store={store} />);
}
