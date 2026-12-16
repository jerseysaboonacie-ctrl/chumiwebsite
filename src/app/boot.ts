/** Replaces everything on the page with the bilingual failure screen of index.html (CONTRACTS 11.3). */
export function showBootFailure(): void {
  const t = document.getElementById("boot-failure");
  if (t instanceof HTMLTemplateElement) document.body.replaceChildren(t.content.cloneNode(true));
}
