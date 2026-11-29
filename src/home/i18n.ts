export type T = (key: string, ...args: Array<string | number>) => string;

/** Uses the i18n table loaded by SiYuan (i18n/zh_CN.json, i18n/en_US.json). */
export function createT(i18n: Record<string, unknown> | undefined): T {
    return (key: string, ...args: Array<string | number>) => {
        let text = i18n && typeof i18n[key] === "string" ? (i18n[key] as string) : key;
        args.forEach((arg, index) => {
            text = text.replace(new RegExp(`\\{${index}\\}`, "g"), String(arg));
        });
        return text;
    };
}

export function isChineseLocale(lang: string | undefined): boolean {
    return (lang || "zh").toLowerCase().startsWith("zh");
}
