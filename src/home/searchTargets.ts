export interface SearchTarget {
    id: string;
    kind: "local" | "web";
    labelKey: string;
    glyph?: string;
    color?: string;
    url?: (query: string) => string;
}

export const SEARCH_TARGETS: SearchTarget[] = [
    { id: "local", kind: "local", labelKey: "targetLocal" },
    {
        id: "google",
        kind: "web",
        labelKey: "targetGoogle",
        glyph: "G",
        color: "#4285f4",
        url: query => `https://www.google.com/search?q=${encodeURIComponent(query)}`,
    },
    {
        id: "bing",
        kind: "web",
        labelKey: "targetBing",
        glyph: "B",
        color: "#258ffb",
        url: query => `https://www.bing.com/search?q=${encodeURIComponent(query)}`,
    },
    {
        id: "baidu",
        kind: "web",
        labelKey: "targetBaidu",
        glyph: "百",
        color: "#2932e1",
        url: query => `https://www.baidu.com/s?wd=${encodeURIComponent(query)}`,
    },
    {
        id: "duckduckgo",
        kind: "web",
        labelKey: "targetDuckDuckGo",
        glyph: "D",
        color: "#de5833",
        url: query => `https://duckduckgo.com/?q=${encodeURIComponent(query)}`,
    },
    {
        id: "sogou",
        kind: "web",
        labelKey: "targetSogou",
        glyph: "S",
        color: "#ff6a00",
        url: query => `https://www.sogou.com/web?query=${encodeURIComponent(query)}`,
    },
];

export function searchTargetById(id: string | undefined): SearchTarget {
    return SEARCH_TARGETS.find(item => item.id === id) || SEARCH_TARGETS[0];
}
