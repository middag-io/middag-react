import { connect as connectMoodle } from "@middag-io/react-inertia/moodle";
import { connect as connectWordPress } from "@middag-io/react-inertia/wordpress";
import { afterEach, describe, expect, it } from "vitest";

import { destroyHostHeaderHeight, initHostHeaderHeight } from "@/base/theme/host-layout-detector";
import { describeHostPage } from "@/base/theme/host-page";
import { detectHostTheme, observedAttributes } from "@/base/theme/host-theme-detector";

const html = document.documentElement;

afterEach(() => {
  describeHostPage({});
  destroyHostHeaderHeight();
  document.body.innerHTML = "";
  document.body.className = "";
  for (const { name } of [...html.attributes]) html.removeAttribute(name);
  localStorage.clear();
});

function headerHeight(markup: string): string {
  document.body.innerHTML = markup;
  const header = document.body.firstElementChild as HTMLElement;
  header.getBoundingClientRect = () => ({ height: 50 }) as DOMRect;
  initHostHeaderHeight();
  destroyHostHeaderHeight();
  return html.style.getPropertyValue("--host-header-height");
}

describe("the page of the host", () => {
  it.each([
    ["Moodle", connectMoodle, '<nav class="navbar"></nav>'],
    ["Moodle", connectMoodle, '<div data-region="navbar"></div>'],
    ["WordPress", connectWordPress, '<div id="wpadminbar"></div>'],
  ])("has the top bar of %s only after its connector", (_host, connect, markup) => {
    expect(headerHeight(markup)).toBe("0px");
    connect()();
    expect(headerHeight(markup)).toBe("50px");
  });

  it("has a top bar that any page marks", () => {
    expect(headerHeight("<div data-host-header></div>")).toBe("50px");
  });

  it.each([
    ["Moodle", connectMoodle, () => document.body.classList.add("bp-dark")],
    ["Moodle", connectMoodle, () => html.setAttribute("data-moodle-theme-mode", "dark")],
    ["Moodle", connectMoodle, () => localStorage.setItem("boost-dark-mode", "1")],
    ["WordPress", connectWordPress, () => html.setAttribute("data-wp-dark", "true")],
    ["WordPress", connectWordPress, () => localStorage.setItem("wp-dark-mode", "Dark")],
  ])("is dark the way %s says it, only after its connector", (_host, connect, darken) => {
    window.matchMedia = (() => ({ matches: false })) as never;
    darken();
    expect(detectHostTheme()).not.toBe("dark");
    connect()();
    expect(detectHostTheme()).toBe("dark");
  });

  it("is watched for the attributes of the host too", () => {
    expect(observedAttributes()).not.toContain("data-wp-dark");
    connectWordPress()();
    expect(observedAttributes()).toEqual(expect.arrayContaining(["class", "data-wp-dark"]));
  });
});
