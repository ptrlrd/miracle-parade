export const TYPED_BOXES = 'input:not([type="checkbox"]), textarea';

export function emptyBoxes(form: ParentNode): void {
  for (const box of form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(TYPED_BOXES)) box.value = "";
}
