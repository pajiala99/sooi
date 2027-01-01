// Phone only: the screens that don't fit in the bottom bar.
import { h, icon } from "../shared/ui.js";
import { t } from "../shared/words.js";
import { passOn } from "./common.js";
export default async function (view) {
  view.append(
    h("div", { class: "pagehead" }, h("div", {}, h("h1", {}, t("more")))),
    h(
      "section",
      { class: "card papers" },
      [
        ["speed", "clock", "speed"],
        ["group", "users", "groupTitle"],
        ["test", "target", "testTitle"],
        ["how", "help", "how"],
        ["settings", "gear", "settings"],
      ].map(([to, ic, w]) =>
        h("a", { href: "#/" + to }, icon(ic), h("span", {}, h("b", {}, t(w))), icon("right")),
      ),
    ),
    passOn(),
  );
}
