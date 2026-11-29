import { Dialog, showMessage } from "siyuan";
import { escapeHtml } from "./format";
import type { T } from "./i18n";
import type { NotebookInfo } from "./types";

export interface NewDocDialogOptions {
    t: T;
    notebooks: NotebookInfo[];
    preferredNotebookId?: string;
    create(notebook: string, title: string): Promise<string>;
    open(id: string): void;
}

export class NewDocDialog {
    private dialog: Dialog | null = null;
    private submitting = false;

    constructor(private options: NewDocDialogOptions) {}

    open(): void {
        const t = this.options.t;
        const notebooks = this.options.notebooks;
        if (!notebooks.length) {
            showMessage(t("notebooksEmpty"), 3000, "info");
            return;
        }
        this.dialog?.destroy();
        const preferred = notebooks.some(item => item.id === this.options.preferredNotebookId)
            ? this.options.preferredNotebookId
            : notebooks[0].id;
        const options = notebooks
            .map(
                item =>
                    `<option value="${escapeHtml(item.id)}"${item.id === preferred ? " selected" : ""}>${escapeHtml(
                        item.name
                    )}</option>`
            )
            .join("");
        const fallbackTitle = t("newDocPlaceholder");

        const content = `<div class="b3-dialog__content syh-dialog syh-newdoc">
  <label class="syh-field">
    <span class="syh-field__label">${escapeHtml(t("newDocTitleLabel"))}</span>
    <input class="b3-text-field syh-field__input" data-role="title" type="text" maxlength="100"
      placeholder="${escapeHtml(fallbackTitle)}" autocomplete="off" spellcheck="false" />
  </label>
  <label class="syh-field">
    <span class="syh-field__label">${escapeHtml(t("newDocNotebook"))}</span>
    <select class="b3-select syh-field__select" data-role="notebook">${options}</select>
  </label>
  <div class="b3-dialog__action">
    <button type="button" class="b3-button b3-button--cancel" data-act="cancel">${escapeHtml(t("cancel"))}</button>
    <button type="button" class="b3-button b3-button--text" data-act="create">${escapeHtml(t("create"))}</button>
  </div>
</div>`;

        const dialog = new Dialog({
            title: t("newDocTitle"),
            width: window.innerWidth <= 720 ? "92vw" : "460px",
            content,
            destroyCallback: () => {
                if (this.dialog === dialog) this.dialog = null;
            },
        });
        this.dialog = dialog;
        this.submitting = false;

        const element = dialog.element;
        const input = element.querySelector<HTMLInputElement>('[data-role="title"]');
        const notebook = element.querySelector<HTMLSelectElement>('[data-role="notebook"]');
        const createButton = element.querySelector<HTMLButtonElement>('[data-act="create"]');
        const cancelButton = element.querySelector<HTMLButtonElement>('[data-act="cancel"]');

        window.setTimeout(() => {
            input?.focus();
            input?.select();
        }, 30);

        const submit = async (): Promise<void> => {
            if (this.submitting || !notebook?.value) return;
            this.submitting = true;
            if (createButton) {
                createButton.disabled = true;
                createButton.textContent = t("creating");
            }
            try {
                const id = await this.options.create(notebook.value, input?.value.trim() || fallbackTitle);
                this.submitting = false;
                dialog.destroy();
                this.options.open(id);
            } catch (error) {
                this.submitting = false;
                console.warn("[sy-homepage] failed to create note", error);
                showMessage(t("createFailed"), 5000, "error");
                if (createButton) {
                    createButton.disabled = false;
                    createButton.textContent = t("create");
                }
            }
        };

        cancelButton?.addEventListener("click", () => dialog.destroy());
        createButton?.addEventListener("click", () => void submit());
        input?.addEventListener("keydown", event => {
            if (event.key === "Enter") {
                event.preventDefault();
                void submit();
            }
        });
        notebook?.addEventListener("keydown", event => {
            if (event.key === "Enter") {
                event.preventDefault();
                void submit();
            }
        });
    }
}
