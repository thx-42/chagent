const unseen = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "LINK"]);

/**
 * The HTML of the element a board numbers `id`: numbers go in document
 * order over the body's elements, scripts and styles apart, as the server
 * counts them.
 */
export function elementHtml(source: string, id: number): string | undefined {
  const document = new DOMParser().parseFromString(source, "text/html");
  const elements = [...document.body.querySelectorAll("*")].filter(
    (element) =>
      !unseen.has(element.tagName) &&
      !element.closest("script,style,noscript,template"),
  );
  return elements[id]?.outerHTML;
}
