<template>
    <div v-if="!connected" class="conn-page">
        <div class="conn-content">
            <div class="topbar glass">
                <span class="mark"></span>
                <h1 style="font-weight: 600; font-size: 15px; margin: 0">
                    {{ t("app.title") }}
                </h1>
                <div class="spacer"></div>
                <button class="btn" @click="toggle">
                    {{ locale === "zh" ? "EN" : "中文" }}
                </button>
                <button class="btn primary" @click="openNewConn">
                    {{ t("conn.new") }}
                </button>
            </div>

            <div class="conn-list-wrap">
                <h2 style="font-size: 18px; margin: 0 0 12px">
                    {{ t("conn.saved") }}
                </h2>
                <div v-if="saved.length === 0" class="empty">
                    {{ t("conn.empty") }}
                </div>
                <div
                    v-for="(c, i) in saved"
                    :key="i"
                    class="conn-card glass tilt-card"
                    @mousemove="
                        tiltCard($event, $event.currentTarget as HTMLElement)
                    "
                    @mouseleave="resetTilt($event.currentTarget as HTMLElement)"
                >
                    <div class="conn-card-info">
                        <div style="font-weight: 600; font-size: 14px">
                            {{ c.host }}:{{ c.port }}
                        </div>
                        <div class="muted" style="font-size: 12px">
                            {{ c.user }} · {{ c.secure ? "FTPS" : "FTP" }} ·
                            {{ c.encoding.toUpperCase() }}
                        </div>
                    </div>
                    <div class="conn-card-actions">
                        <button
                            class="btn primary"
                            :disabled="connectingIndex === i"
                            @click="connectSaved(i)"
                        >
                            {{
                                connectingIndex === i
                                    ? t("conn.connecting")
                                    : t("conn.connect")
                            }}
                        </button>
                        <button class="btn" @click="openEditConn(i)">
                            {{ t("conn.edit") }}
                        </button>
                        <button class="btn danger" @click="deleteSaved(i)">
                            {{ t("conn.delete") }}
                        </button>
                    </div>
                </div>
            </div>

            <!-- Connection modal -->
            <div
                v-if="showConnModal"
                class="modal-backdrop"
                @mousedown.self="backdropDown = true"
                @click.self="onBackdropClose(() => (showConnModal = false))"
            >
                <div class="modal">
                    <h3>{{ t("conn.modalTitle") }}</h3>
                    <div class="field">
                        <label>{{ t("conn.host") }}</label>
                        <input
                            v-model="connForm.host"
                            class="input"
                            placeholder="ftp.example.com"
                        />
                    </div>
                    <div class="row2">
                        <div class="field">
                            <label>{{ t("conn.user") }}</label>
                            <input
                                v-model="connForm.user"
                                class="input"
                                placeholder="anonymous"
                            />
                        </div>
                        <div class="field">
                            <label>{{ t("conn.port") }}</label>
                            <input
                                v-model.number="connForm.port"
                                class="input"
                                type="number"
                            />
                        </div>
                    </div>
                    <div class="field">
                        <label>{{ t("conn.password") }}</label>
                        <div class="password-wrap">
                            <input
                                v-model="connForm.password"
                                class="input"
                                :type="showPassword ? 'text' : 'password'"
                                placeholder="********"
                            />
                            <button
                                type="button"
                                class="password-toggle"
                                :aria-label="
                                    showPassword
                                        ? t('conn.hidePassword')
                                        : t('conn.showPassword')
                                "
                                :title="
                                    showPassword
                                        ? t('conn.hidePassword')
                                        : t('conn.showPassword')
                                "
                                @click="showPassword = !showPassword"
                            >
                                <svg
                                    v-if="showPassword"
                                    viewBox="0 0 24 24"
                                    width="16"
                                    height="16"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="1.8"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    aria-hidden="true"
                                >
                                    <path
                                        d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"
                                    />
                                    <path
                                        d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"
                                    />
                                    <path
                                        d="M14.12 14.12a3 3 0 1 1-4.24-4.24"
                                    />
                                    <line x1="1" y1="1" x2="23" y2="23" />
                                </svg>
                                <svg
                                    v-else
                                    viewBox="0 0 24 24"
                                    width="16"
                                    height="16"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="1.8"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    aria-hidden="true"
                                >
                                    <path
                                        d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"
                                    />
                                    <circle cx="12" cy="12" r="3" />
                                </svg>
                            </button>
                        </div>
                    </div>
                    <label class="checkbox-row">
                        <input v-model="connForm.secure" type="checkbox" />
                        {{ t("conn.secure") }}
                    </label>
                    <div class="field">
                        <label>{{ t("conn.encoding") }}</label>
                        <select v-model="connForm.encoding" class="input">
                            <option value="utf8">UTF-8</option>
                            <option value="gbk">GBK (中文)</option>
                        </select>
                    </div>
                    <div class="modal-actions">
                        <button class="btn" @click="showConnModal = false">
                            {{ t("conn.cancel") }}
                        </button>
                        <button class="btn primary" @click="saveConn">
                            {{ t("conn.save") }}
                        </button>
                    </div>
                    <p
                        v-if="connError"
                        class="muted"
                        style="
                            color: var(--danger);
                            margin: 8px 0 0;
                            font-size: 12px;
                        "
                    >
                        {{ connError }}
                    </p>
                </div>
            </div>
        </div>
    </div>

    <div v-else class="main">
        <div v-if="dragOver" class="full-drop-overlay">
            Drop files here to upload
        </div>
        <div class="topbar">
            <span class="mark"></span>
            <h1 style="font-weight: 600; font-size: 15px; margin: 0">
                {{ t("app.title") }}
            </h1>
            <div class="conn-info">
                <span class="pill"
                    ><span class="dot on"></span>{{ conn.host }}:{{
                        conn.port
                    }}</span
                >
                <span class="pill">{{ conn.user }}</span>
                <span v-if="conn.secure" class="pill">FTPS</span>
            </div>
            <div class="spacer"></div>
            <button class="btn" @click="toggle">
                {{ locale === "zh" ? "EN" : "中文" }}
            </button>
            <button class="btn" @click="refresh" :disabled="loading">
                {{ t("files.refresh") }}
            </button>
            <button class="btn" @click="showMkdir = true">
                {{ t("files.newFolder") }}
            </button>
            <label class="btn" style="cursor: pointer">
                {{ t("files.upload") }}
                <input
                    type="file"
                    multiple
                    style="display: none"
                    @change="onUpload"
                />
            </label>
            <button class="btn danger" @click="disconnect">
                {{ t("conn.disconnect") }}
            </button>
        </div>

        <div class="toolbar">
            <div class="crumbs">
                <span
                    v-for="(c, i) in crumbs"
                    :key="i"
                    class="crumb"
                    :class="{ active: i === crumbs.length - 1 }"
                    @click="goCrumb(i)"
                    >{{ i === 0 ? "/" : c.split("/").pop() }}</span
                >
            </div>
            <div v-if="listingFilter" class="filter-chip">
                <span class="muted">{{ t("files.filteredBy") }}</span>
                <span class="hl">{{ listingFilter.highlight }}</span>
                <span class="muted">({{ visibleItems.length }})</span>
                <button type="button" class="link-btn" @click="clearFilter">
                    {{ t("files.filterClear") }}
                </button>
            </div>
            <div class="spacer"></div>
            <form class="search-box" @submit.prevent="runSearch">
                <input
                    v-model="searchQuery"
                    class="input search-input"
                    type="search"
                    :placeholder="t('files.searchPlaceholder')"
                />
                <button
                    class="btn"
                    type="submit"
                    :disabled="searching || !searchQuery.trim()"
                >
                    {{ searching ? t("files.searching") : t("files.search") }}
                </button>
                <button
                    v-if="searchActive"
                    class="btn"
                    type="button"
                    @click="clearSearch"
                >
                    {{ t("files.searchClear") }}
                </button>
            </form>
        </div>

        <div
            v-if="!searchActive"
            class="table-wrap"
            @dragover="onTableDragOver"
            @dragleave="onTableDragLeave"
            @drop="onTableDrop"
            :class="{ 'drag-over': dragOver }"
        >
            <div v-if="dragOver" class="drop-overlay">
                Drop files here to upload
            </div>
            <table v-if="visibleItems.length">
                <thead>
                    <tr>
                        <th>Name</th>
                        <th>Type</th>
                        <th class="right">Size</th>
                        <th>Modified</th>
                        <th class="right">Actions</th>
                    </tr>
                </thead>
                <tbody>
                    <tr
                        v-for="it in visibleItems"
                        :key="it.name"
                        draggable="true"
                        :class="{
                            'drop-target':
                                dragMoveTarget === it.name && it.type === 'dir',
                        }"
                        @dragstart="onRowDragStart($event, it)"
                        @dragend="onRowDragEnd"
                        @dragover="onRowDragOver($event, it)"
                        @dragleave="onRowDragLeave($event, it)"
                        @drop="onRowDrop($event, it)"
                    >
                        <td>
                            <div class="name-cell">
                                <span class="type-tag">{{
                                    it.type === "dir" ? "dir" : "file"
                                }}</span>
                                <a
                                    v-if="it.type === 'dir'"
                                    href="#"
                                    @click.prevent="openDir(it.name)"
                                >
                                    <span
                                        v-for="(p, i) in highlightParts(
                                            it.name,
                                            filterHighlight,
                                        )"
                                        :key="i"
                                        :class="{ hl: p.match }"
                                        >{{ p.text }}</span
                                    >
                                </a>
                                <span v-else>
                                    <span
                                        v-for="(p, i) in highlightParts(
                                            it.name,
                                            filterHighlight,
                                        )"
                                        :key="i"
                                        :class="{ hl: p.match }"
                                        >{{ p.text }}</span
                                    >
                                </span>
                            </div>
                        </td>
                        <td class="muted">{{ it.type }}</td>
                        <td class="right muted">
                            {{ it.type === "dir" ? "-" : formatSize(it.size) }}
                        </td>
                        <td class="muted">{{ formatDate(it.modified) }}</td>
                        <td class="right">
                            <div class="actions">
                                <button
                                    class="link-btn"
                                    @click="
                                        it.type === 'dir'
                                            ? downloadFolder(it)
                                            : download(it)
                                    "
                                >
                                    {{ t("files.download") }}
                                </button>
                                <button
                                    class="link-btn"
                                    @click="startRename(it)"
                                >
                                    {{ t("files.rename") }}
                                </button>
                                <button class="link-btn" @click="openMove(it)">
                                    {{ t("files.move") }}
                                </button>
                                <button
                                    class="link-btn danger"
                                    @click="removeItem(it)"
                                >
                                    {{ t("files.delete") }}
                                </button>
                            </div>
                        </td>
                    </tr>
                </tbody>
            </table>
            <div v-else class="empty">
                {{
                    loading
                        ? t("files.loading")
                        : listingFilter
                          ? t("files.filterEmpty")
                          : t("files.empty")
                }}
            </div>
        </div>

        <div v-if="searchActive" class="table-wrap search-results">
            <table v-if="searchResults.length">
                <thead>
                    <tr>
                        <th>Name</th>
                        <th>{{ t("files.path") }}</th>
                        <th class="right">Size</th>
                        <th>Modified</th>
                        <th class="right">Actions</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="r in searchResults" :key="r.path">
                        <td>
                            <div class="name-cell">
                                <span class="type-tag">{{
                                    r.type === "dir" ? "dir" : "file"
                                }}</span>
                                <a
                                    href="#"
                                    @click.prevent="openSearchResult(r)"
                                >
                                    <span
                                        v-for="(p, i) in highlightParts(
                                            r.name,
                                            searchApplied,
                                        )"
                                        :key="i"
                                        :class="{ hl: p.match }"
                                        >{{ p.text }}</span
                                    >
                                </a>
                            </div>
                        </td>
                        <td class="muted path-cell" :title="r.path">
                            <span
                                v-for="(p, i) in highlightParts(
                                    r.path,
                                    searchApplied,
                                )"
                                :key="i"
                                :class="{ hl: p.match }"
                                >{{ p.text }}</span
                            >
                        </td>
                        <td class="right muted">
                            {{ r.type === "dir" ? "-" : formatSize(r.size) }}
                        </td>
                        <td class="muted">{{ formatDate(r.modified) }}</td>
                        <td class="right">
                            <div class="actions">
                                <button
                                    class="link-btn"
                                    @click="openSearchResult(r)"
                                >
                                    {{
                                        r.type === "dir"
                                            ? t("files.openFolder")
                                            : t("files.reveal")
                                    }}
                                </button>
                            </div>
                        </td>
                    </tr>
                </tbody>
            </table>
            <div v-else class="empty">
                {{ searching ? t("files.searching") : t("files.searchEmpty") }}
            </div>
        </div>

        <div class="status-bar">
            <span v-if="searchActive"
                >{{ searchResults.length }} {{ t("files.searchResults") }}</span
            >
            <span v-else>{{ visibleItems.length }} {{ t("files.items") }}</span>
            <span v-if="searchActive && searchNotice" class="muted">{{
                searchNotice
            }}</span>
            <span v-if="uploadProgress !== null"
                >Upload: {{ uploadProgress }}%</span
            >
            <span v-if="downloadProgress !== null"
                >Download: {{ downloadProgress }}%</span
            >
            <span v-if="status">{{ status }}</span>
        </div>
    </div>

    <!-- New folder modal -->
    <div
        v-if="showMkdir"
        class="modal-backdrop"
        @mousedown.self="backdropDown = true"
        @click.self="onBackdropClose(() => (showMkdir = false))"
    >
        <div class="modal">
            <h3>{{ t("modal.newFolder") }}</h3>
            <input
                v-model="newFolderName"
                class="input"
                :placeholder="t('modal.newFolderPlaceholder')"
                @keyup.enter="createFolder"
            />
            <div class="modal-actions">
                <button class="btn" @click="showMkdir = false">
                    {{ t("conn.cancel") }}
                </button>
                <button class="btn primary" @click="createFolder">
                    {{ t("modal.create") }}
                </button>
            </div>
        </div>
    </div>

    <!-- Rename modal -->
    <div
        v-if="renameTarget"
        class="modal-backdrop"
        @mousedown.self="backdropDown = true"
        @click.self="onBackdropClose(() => (renameTarget = null))"
    >
        <div class="modal">
            <h3>{{ t("modal.rename") }}</h3>
            <input v-model="renameTo" class="input" @keyup.enter="doRename" />
            <div class="modal-actions">
                <button class="btn" @click="renameTarget = null">
                    {{ t("conn.cancel") }}
                </button>
                <button class="btn primary" @click="doRename">
                    {{ t("conn.save") }}
                </button>
            </div>
        </div>
    </div>

    <!-- Move modal -->
    <div
        v-if="moveTarget"
        class="modal-backdrop"
        @mousedown.self="backdropDown = true"
        @click.self="onBackdropClose(closeMove)"
    >
        <div class="modal move-modal">
            <h3>{{ t("modal.move") }}: {{ moveTarget.name }}</h3>
            <div class="muted" style="font-size: 12px; margin-bottom: 8px">
                {{ t("modal.moveTo") }}: {{ moveDest || "/" }}
            </div>
            <div class="tree-box">
                <div
                    class="tree-node"
                    :class="{ selected: moveDest === '/' }"
                    @click="moveDest = '/'"
                >
                    <span class="tree-toggle-spacer"></span>
                    <span class="tree-label">/ {{ t("modal.moveRoot") }}</span>
                </div>
                <div
                    v-for="n in visibleMoveNodes"
                    :key="n.path"
                    class="tree-node"
                    :style="{ paddingLeft: 12 + n.depth * 16 + 'px' }"
                    :class="{
                        selected: moveDest === n.path,
                        disabled: isInvalidMoveDest(n.path),
                    }"
                    @click="!isInvalidMoveDest(n.path) && (moveDest = n.path)"
                >
                    <button class="tree-toggle" @click.stop="toggleMoveNode(n)">
                        {{ n.expanded ? "▾" : "▸" }}
                    </button>
                    <span class="tree-label">{{ n.name }}</span>
                    <span v-if="n.loading" class="muted" style="font-size: 11px"
                        >…</span
                    >
                </div>
                <div
                    v-if="moveTreeLoading"
                    class="muted"
                    style="padding: 8px 12px; font-size: 12px"
                >
                    {{ t("files.loading") }}
                </div>
            </div>
            <div class="modal-actions">
                <button class="btn" @click="closeMove">
                    {{ t("conn.cancel") }}
                </button>
                <button
                    class="btn primary"
                    :disabled="!canConfirmMove"
                    @click="confirmMove"
                >
                    {{ t("modal.move") }}
                </button>
            </div>
        </div>
    </div>

    <!-- Toast -->
    <div v-if="toast" class="toast" :class="{ err: toast.err }">
        <div>{{ toast.msg }}</div>
        <div v-if="toast.progress !== undefined" class="toast-progress">
            <div
                class="toast-progress-bar"
                :style="{ width: toast.progress + '%' }"
            ></div>
        </div>
    </div>
</template>

<script setup lang="ts">
const { t, locale, toggle } = useI18n();

const connected = ref(false);
const connectingIndex = ref(-1);
const loading = ref(false);
const conn = ref<any>(null);
const currentPath = ref("/");
const items = ref<any[]>([]);
const status = ref("");

const searchQuery = ref("");
const searchApplied = ref("");
const searchResults = ref<any[]>([]);
const searching = ref(false);
const searchActive = ref(false);
const searchNotice = ref("");

interface ListingFilter {
    match: string;
    mode: "tokens" | "exact";
    highlight: string;
}
const listingFilter = ref<ListingFilter | null>(null);
const filterHighlight = computed(() => listingFilter.value?.highlight ?? "");
const visibleItems = computed(() => {
    const f = listingFilter.value;
    if (!f) return items.value;
    const lower = (name: string) => String(name).toLowerCase();
    if (f.mode === "exact") {
        const needle = f.match.toLowerCase();
        return items.value.filter((it) => lower(it.name).includes(needle));
    }
    const tokens = queryTokens(f.match);
    if (!tokens.length) return items.value;
    return items.value.filter((it) => {
        const name = lower(it.name);
        return tokens.some((tok) => name.includes(tok));
    });
});

const saved = ref<any[]>([]);
const showConnModal = ref(false);
const editingIndex = ref(-1);
const connForm = reactive({
    host: "",
    port: 21,
    user: "anonymous",
    password: "",
    secure: false,
    encoding: "utf8",
});
const connError = ref("");
const showPassword = ref(false);

const showMkdir = ref(false);
const newFolderName = ref("");
const renameTarget = ref<any>(null);
const renameTo = ref("");
const backdropDown = ref(false);
const toast = ref<{ msg: string; err: boolean; progress?: number } | null>(
    null,
);

function onBackdropClose(close: () => void) {
    if (backdropDown.value) close();
    backdropDown.value = false;
}

// preview state

const uploadProgress = ref<number | null>(null);
const downloadProgress = ref<number | null>(null);
const dragOver = ref(false);
const draggingItem = ref<any>(null);
const dragMoveTarget = ref<string | null>(null);
const mouseX = ref(0);
const mouseY = ref(0);
const bgCanvas = ref<HTMLCanvasElement | null>(null);

const moveTarget = ref<any>(null);
const moveDest = ref("/");
const moveTree = ref<any[]>([]);
const moveTreeLoading = ref(false);

let toastTimer: any = null;
function showToast(msg: string, err = false, progress?: number) {
    toast.value = { msg, err, progress };
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toast.value = null;
    }, 3000);
}

function joinPath(base: string, name: string) {
    if (!base || base === "/") return "/" + name;
    return base.replace(/\/+$/, "") + "/" + name;
}
function isInternalDrag(e: DragEvent) {
    return Array.from(e.dataTransfer?.types || []).includes(
        "application/x-nuxtftp-path",
    );
}
function hasFilesDrag(e: DragEvent) {
    return Array.from(e.dataTransfer?.types || []).includes("Files");
}

// load saved connections
if (import.meta.client) {
    try {
        const raw = localStorage.getItem("ftp-connections");
        if (raw) saved.value = JSON.parse(raw);
    } catch {}
}
function persistSaved() {
    if (import.meta.client)
        localStorage.setItem("ftp-connections", JSON.stringify(saved.value));
}

function openNewConn() {
    editingIndex.value = -1;
    Object.assign(connForm, {
        host: "",
        port: 21,
        user: "anonymous",
        password: "",
        secure: false,
        encoding: "utf8",
    });
    connError.value = "";
    showPassword.value = false;
    showConnModal.value = true;
}
function openEditConn(i: number) {
    editingIndex.value = i;
    Object.assign(connForm, saved.value[i]);
    connError.value = "";
    showPassword.value = false;
    showConnModal.value = true;
}
function saveConn() {
    if (!connForm.host.trim()) {
        connError.value = "Host is required";
        return;
    }
    const entry = { ...connForm };
    if (editingIndex.value >= 0) {
        saved.value[editingIndex.value] = entry;
    } else {
        saved.value.push(entry);
    }
    persistSaved();
    showConnModal.value = false;
}
function deleteSaved(i: number) {
    if (!confirm("Delete this connection?")) return;
    saved.value.splice(i, 1);
    persistSaved();
}

const crumbs = computed(() => {
    const parts = currentPath.value.split("/").filter(Boolean);
    const result: string[] = ["/"];
    let acc = "";
    for (const p of parts) {
        acc += "/" + p;
        result.push(acc);
    }
    return result;
});

if (import.meta.client) {
    onMounted(async () => {
        try {
            const savedConn = sessionStorage.getItem("ftp-conn");
            const savedCfg = sessionStorage.getItem("ftp-conn-config");
            if (savedConn && savedCfg) {
                conn.value = JSON.parse(savedConn);
                connected.value = true;
                const savedPath = sessionStorage.getItem("ftp-path") || "/";
                await loadList(savedPath).catch(async () => {
                    try {
                        await connectWithConfig(JSON.parse(savedCfg));
                    } catch {
                        connected.value = false;
                        conn.value = null;
                    }
                });
            }
        } catch {}
    });
}

function onBgMouseMove(e: MouseEvent) {
    mouseX.value = e.clientX;
    mouseY.value = e.clientY;
}

function tiltCard(e: MouseEvent, el: HTMLElement | null) {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    el.style.transform =
        "perspective(900px) rotateY(" +
        x * 12 +
        "deg) rotateX(" +
        -y * 12 +
        "deg) scale(1.02)";
}

function resetTilt(el: HTMLElement | null) {
    if (el) el.style.transform = "";
}

onMounted(() => {
    if (!import.meta.client) return;
    let dragCounter = 0;
    const onDragEnter = (e: DragEvent) => {
        if (!hasFilesDrag(e) || isInternalDrag(e)) return;
        e.preventDefault();
        dragCounter++;
        dragOver.value = true;
    };
    const onDragOver = (e: DragEvent) => {
        if (!hasFilesDrag(e) || isInternalDrag(e)) return;
        e.preventDefault();
        dragOver.value = true;
    };
    const onDragLeave = (e: DragEvent) => {
        if (!hasFilesDrag(e) || isInternalDrag(e)) return;
        dragCounter--;
        if (dragCounter <= 0) {
            dragCounter = 0;
            dragOver.value = false;
        }
    };
    const onDrop = (e: DragEvent) => {
        if (isInternalDrag(e)) return;
        const files = e.dataTransfer?.files;
        if (!files || !files.length) return;
        e.preventDefault();
        dragCounter = 0;
        dragOver.value = false;
        const fake = { target: { files, value: "" } } as any;
        onUpload(fake);
    };
    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
});

function formatSize(bytes: number) {
    if (!bytes) return "0 B";
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    if (bytes < 1024 * 1024 * 1024)
        return (bytes / 1024 / 1024).toFixed(1) + " MB";
    return (bytes / 1024 / 1024 / 1024).toFixed(2) + " GB";
}
function formatDate(iso: string | null) {
    if (!iso) return "-";
    const d = new Date(iso);
    return d.toLocaleString();
}

function previewable(it: any) {
    if (it.type === "dir") return false;
    const ext = (it.name.split(".").pop() || "").toLowerCase();
    const imageExts = ["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg"];
    const textExts = [
        "txt",
        "json",
        "xml",
        "csv",
        "log",
        "md",
        "js",
        "ts",
        "css",
        "html",
        "htm",
        "yml",
        "yaml",
        "ini",
        "conf",
    ];
    return imageExts.includes(ext) || textExts.includes(ext);
}
async function connectWithConfig(cfg: any) {
    const res = await $fetch("/api/ftp/connect", {
        method: "POST",
        body: cfg,
    });
    conn.value = res;
    connected.value = true;
    currentPath.value = res.cwd || "/";
    await loadList();
    if (import.meta.client) {
        sessionStorage.setItem("ftp-path", currentPath.value);
        sessionStorage.setItem("ftp-conn", JSON.stringify(conn.value));
        sessionStorage.setItem("ftp-conn-config", JSON.stringify(cfg));
    }
}

async function connectSaved(i: number) {
    connectingIndex.value = i;
    try {
        await connectWithConfig(saved.value[i]);
        // update saved entry with latest (no change)
    } catch (e: any) {
        showToast(
            e?.data?.statusMessage || e?.message || "Connection failed",
            true,
        );
    } finally {
        connectingIndex.value = -1;
    }
}

async function disconnect() {
    try {
        await $fetch("/api/ftp/disconnect", {
            method: "POST",
            body: { id: conn.value.id },
        });
    } catch {}
    connected.value = false;
    conn.value = null;
    items.value = [];
    currentPath.value = "/";
    clearSearch();
    clearFilter();
    if (import.meta.client) {
        sessionStorage.removeItem("ftp-conn");
        sessionStorage.removeItem("ftp-conn-config");
        sessionStorage.removeItem("ftp-path");
    }
}

async function loadList(path?: string, opts: { keepFilter?: boolean } = {}) {
    clearSearch();
    if (!opts.keepFilter) clearFilter();
    loading.value = true;
    status.value = "";
    try {
        const res: any = await $fetch("/api/ftp/list", {
            query: { id: conn.value.id, path: path || currentPath.value },
        });
        currentPath.value = res.path;
        items.value = res.items;
        if (import.meta.client)
            sessionStorage.setItem("ftp-path", currentPath.value);
    } catch (e: any) {
        showToast(e?.data?.statusMessage || e?.message || "List failed", true);
    } finally {
        loading.value = false;
    }
}

async function refresh() {
    await loadList(currentPath.value, { keepFilter: true });
}

async function runSearch() {
    const q = searchQuery.value.trim();
    if (!q) return;
    searching.value = true;
    searchActive.value = true;
    searchNotice.value = "";
    searchApplied.value = q;
    try {
        const res: any = await $fetch("/api/ftp/search", {
            query: { id: conn.value.id, path: currentPath.value, q },
        });
        searchResults.value = res.results || [];
        if (res.timedOut) searchNotice.value = t("files.searchTimedOut");
        else if (res.truncated) searchNotice.value = t("files.searchTruncated");
    } catch (e: any) {
        searchResults.value = [];
        showToast(
            e?.data?.statusMessage || e?.message || t("toast.failed"),
            true,
        );
    } finally {
        searching.value = false;
    }
}

function clearSearch() {
    searchQuery.value = "";
    searchApplied.value = "";
    searchResults.value = [];
    searchActive.value = false;
    searchNotice.value = "";
}

function clearFilter() {
    listingFilter.value = null;
}

function queryTokens(query: string) {
    return query.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

function nameMatchesQuery(name: string, query: string) {
    const lower = name.toLowerCase();
    return queryTokens(query).some((tok) => lower.includes(tok));
}

function escapeRegExp(value: string) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Split text into alternating plain/matched segments so the UI can wrap the
// matches in <span class="hl"> without touching anything else.
function highlightParts(text: string, query: string) {
    const tokens = queryTokens(query);
    if (!tokens.length) return [{ text, match: false }];
    const pattern = new RegExp(
        "(" + tokens.map(escapeRegExp).join("|") + ")",
        "gi",
    );
    return text
        .split(pattern)
        .filter((part) => part !== "")
        .map((part) => ({
            text: part,
            match: tokens.includes(part.toLowerCase()),
        }));
}

function parentDir(path: string) {
    const idx = path.lastIndexOf("/");
    if (idx <= 0) return "/";
    const parent = path.slice(0, idx);
    // Windows-style FTP roots look like "D:/FTP".
    return parent.endsWith(":") ? parent + "/" : parent;
}

async function openSearchResult(r: any) {
    // Opening a directory is the direct route. For a file we enter its parent
    // and narrow the listing down to the matched name, so the file is visible
    // without scanning the whole folder.
    if (r.type === "dir") {
        await loadList(r.path);
        return;
    }
    const q = searchApplied.value.trim();
    await loadList(parentDir(r.path));
    const matchedByName = !!q && nameMatchesQuery(r.name, q);
    listingFilter.value = {
        match: matchedByName ? q : r.name,
        mode: matchedByName ? "tokens" : "exact",
        highlight: q || r.name,
    };
}

async function openDir(name: string) {
    const next =
        currentPath.value === "/" ? "/" + name : currentPath.value + "/" + name;
    await loadList(next);
}

function goCrumb(i: number) {
    if (i === 0) {
        // The account root may not be "/" (e.g. Windows FTP reports "D:/FTP").
        loadList(conn.value?.cwd || "/");
        return;
    }
    const target = crumbs.value[i];
    loadList(target);
}

async function createFolder() {
    const name = newFolderName.value.trim();
    if (!name) return;
    const path =
        currentPath.value === "/" ? "/" + name : currentPath.value + "/" + name;
    try {
        await $fetch("/api/ftp/mkdir", {
            method: "POST",
            body: { id: conn.value.id, path },
        });
        showMkdir.value = false;
        newFolderName.value = "";
        showToast(t("toast.folderCreated"));
        await loadList(currentPath.value);
    } catch (e: any) {
        showToast(
            e?.data?.statusMessage || e?.message || t("toast.failed"),
            true,
        );
    }
}

function startRename(it: any) {
    renameTarget.value = it;
    renameTo.value = it.name;
}
async function doRename() {
    if (!renameTarget.value) return;
    const from =
        currentPath.value === "/"
            ? "/" + renameTarget.value.name
            : currentPath.value + "/" + renameTarget.value.name;
    const to =
        currentPath.value === "/"
            ? "/" + renameTo.value
            : currentPath.value + "/" + renameTo.value;
    try {
        await $fetch("/api/ftp/rename", {
            method: "POST",
            body: { id: conn.value.id, from, to },
        });
        renameTarget.value = null;
        showToast(t("toast.renamed"));
        await loadList(currentPath.value);
    } catch (e: any) {
        showToast(
            e?.data?.statusMessage || e?.message || t("toast.failed"),
            true,
        );
    }
}

async function removeItem(it: any) {
    if (!confirm(`Delete ${it.name}?`)) return;
    const path =
        currentPath.value === "/"
            ? "/" + it.name
            : currentPath.value + "/" + it.name;
    try {
        await $fetch("/api/ftp/remove", {
            method: "POST",
            body: { id: conn.value.id, path, type: it.type },
        });
        showToast(t("toast.deleted"));
        await loadList(currentPath.value);
    } catch (e: any) {
        showToast(
            e?.data?.statusMessage || e?.message || t("toast.failed"),
            true,
        );
    }
}

function onRowDragStart(e: DragEvent, it: any) {
    draggingItem.value = it;
    e.dataTransfer?.setData(
        "application/x-nuxtftp-path",
        JSON.stringify({ name: it.name, type: it.type }),
    );
    if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
}
function onRowDragEnd() {
    draggingItem.value = null;
    dragMoveTarget.value = null;
}
function onRowDragOver(e: DragEvent, it: any) {
    if (!isInternalDrag(e)) return;
    if (it.type !== "dir") return;
    if (draggingItem.value && draggingItem.value.name === it.name) return;
    e.preventDefault();
    e.stopPropagation();
    dragMoveTarget.value = it.name;
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
}
function onRowDragLeave(e: DragEvent, it: any) {
    if (dragMoveTarget.value === it.name) dragMoveTarget.value = null;
}
async function onRowDrop(e: DragEvent, it: any) {
    if (!isInternalDrag(e)) return;
    if (it.type !== "dir") return;
    e.preventDefault();
    e.stopPropagation();
    const data = e.dataTransfer?.getData("application/x-nuxtftp-path");
    dragMoveTarget.value = null;
    if (!data) return;
    try {
        const dragged = JSON.parse(data);
        if (!dragged?.name || dragged.name === it.name) return;
        const destDir = joinPath(currentPath.value, it.name);
        await moveItemToPath(dragged, destDir);
    } catch {}
}
function onTableDragOver(e: DragEvent) {
    if (isInternalDrag(e)) {
        dragOver.value = false;
        return;
    }
    if (!hasFilesDrag(e)) return;
    e.preventDefault();
    dragOver.value = true;
}
function onTableDragLeave(e: DragEvent) {
    if (isInternalDrag(e)) return;
    dragOver.value = false;
}
function onTableDrop(e: DragEvent) {
    if (isInternalDrag(e)) {
        dragOver.value = false;
        return;
    }
    if (!hasFilesDrag(e)) return;
    e.preventDefault();
    dragOver.value = false;
    const files = e.dataTransfer?.files;
    if (files && files.length) {
        const fake = { target: { files, value: "" } } as any;
        onUpload(fake);
    }
}
async function moveItemToPath(dragged: any, destDir: string) {
    const from = joinPath(currentPath.value, dragged.name);
    const to = joinPath(destDir, dragged.name);
    if (from === to) return;
    if (dragged.type === "dir" && (to === from || to.startsWith(from + "/"))) {
        showToast(t("toast.failed"), true);
        return;
    }
    try {
        await $fetch("/api/ftp/rename", {
            method: "POST",
            body: { id: conn.value.id, from, to },
        });
        showToast(t("toast.moved"));
        await loadList(currentPath.value);
    } catch (e: any) {
        showToast(
            e?.data?.statusMessage || e?.message || t("toast.failed"),
            true,
        );
    }
}

function openMove(it: any) {
    moveTarget.value = it;
    moveDest.value = "/";
    moveTree.value = [];
    loadMoveTree();
}
function closeMove() {
    moveTarget.value = null;
    moveTree.value = [];
}
async function loadMoveTree() {
    moveTreeLoading.value = true;
    try {
        const res: any = await $fetch("/api/ftp/list", {
            query: { id: conn.value.id, path: "/" },
        });
        moveTree.value = (res.items || [])
            .filter((x: any) => x.type === "dir")
            .map((x: any) => ({
                name: x.name,
                path: "/" + x.name,
                depth: 0,
                children: [],
                expanded: false,
                loaded: false,
                loading: false,
            }));
    } catch {
        moveTree.value = [];
    } finally {
        moveTreeLoading.value = false;
    }
}
async function toggleMoveNode(node: any) {
    if (node.expanded) {
        node.expanded = false;
        return;
    }
    node.expanded = true;
    if (node.loaded) return;
    node.loading = true;
    try {
        const res: any = await $fetch("/api/ftp/list", {
            query: { id: conn.value.id, path: node.path },
        });
        node.children = (res.items || [])
            .filter((x: any) => x.type === "dir")
            .map((x: any) => ({
                name: x.name,
                path: joinPath(node.path, x.name),
                depth: node.depth + 1,
                children: [],
                expanded: false,
                loaded: false,
                loading: false,
            }));
        node.loaded = true;
    } catch {
        node.children = [];
        node.loaded = true;
    } finally {
        node.loading = false;
    }
}
function isInvalidMoveDest(dest: string) {
    if (!moveTarget.value) return false;
    const from = joinPath(currentPath.value, moveTarget.value.name);
    const to = joinPath(dest, moveTarget.value.name);
    if (dest === currentPath.value) return true;
    if (from === to) return true;
    if (
        moveTarget.value.type === "dir" &&
        (dest === from || dest.startsWith(from + "/"))
    )
        return true;
    return false;
}
function flattenMoveNodes(nodes: any[], out: any[] = []) {
    for (const n of nodes) {
        out.push(n);
        if (n.expanded && n.children?.length) flattenMoveNodes(n.children, out);
    }
    return out;
}
const visibleMoveNodes = computed(() => flattenMoveNodes(moveTree.value));
const canConfirmMove = computed(
    () => !!moveTarget.value && !isInvalidMoveDest(moveDest.value),
);
async function confirmMove() {
    if (!moveTarget.value || !canConfirmMove.value) return;
    await moveItemToPath(moveTarget.value, moveDest.value);
    closeMove();
}

async function onUpload(e: Event) {
    const input = e.target as HTMLInputElement;
    const files = input.files;
    if (!files || !files.length) return;
    uploadProgress.value = 0;
    for (const f of Array.from(files)) {
        const fd = new FormData();
        fd.append("id", conn.value.id);
        fd.append("path", currentPath.value);
        fd.append("file", f);
        showToast(t("toast.uploaded") + " " + f.name, false, 0);
        try {
            await new Promise<void>((resolve, reject) => {
                const xhr = new XMLHttpRequest();
                xhr.open("POST", "/api/ftp/upload");
                xhr.upload.onprogress = (ev) => {
                    if (ev.lengthComputable) {
                        uploadProgress.value = Math.round(
                            (ev.loaded / ev.total) * 100,
                        );
                        if (toast.value)
                            toast.value.progress = uploadProgress.value;
                    }
                };
                xhr.onload = () => {
                    if (xhr.status >= 200 && xhr.status < 300) resolve();
                    else reject(new Error(xhr.responseText));
                };
                xhr.onerror = () => reject(new Error("Network error"));
                xhr.send(fd);
            });
            showToast(t("toast.uploaded") + " " + f.name);
        } catch (err: any) {
            showToast(err?.message || t("toast.failed") + ": " + f.name, true);
        }
    }
    uploadProgress.value = null;
    if (input.value !== undefined) input.value = "";
    await loadList(currentPath.value);
}

function onDrop(e: DragEvent) {
    const files = e.dataTransfer?.files;
    if (!files || !files.length) return;
    const fakeEvent = { target: { files, value: "" } } as any;
    onUpload(fakeEvent);
}

function itemPath(it: any) {
    return currentPath.value === "/"
        ? "/" + it.name
        : currentPath.value + "/" + it.name;
}

async function saveFromUrl(url: string, filename: string, pending = "") {
    if (pending) status.value = pending;
    downloadProgress.value = null;
    try {
        const res = await fetch(url);
        if (!res.ok) {
            let msg = t("toast.failed");
            try {
                const data = await res.json();
                msg = data?.statusMessage || data?.message || msg;
            } catch {}
            throw new Error(msg);
        }
        const total = Number(res.headers.get("Content-Length")) || 0;
        if (total) {
            if (pending) status.value = "";
            downloadProgress.value = 0;
        } else {
            // Streamed zip archives have no Content-Length; keep an
            // indeterminate status instead of a frozen 0%.
            status.value = t("files.downloading");
            downloadProgress.value = null;
        }
        const reader = res.body?.getReader();
        const chunks: Uint8Array[] = [];
        let received = 0;
        if (reader) {
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                if (value) {
                    chunks.push(value);
                    received += value.length;
                    if (total)
                        downloadProgress.value = Math.round(
                            (received / total) * 100,
                        );
                }
            }
        }
        const blob = new Blob(chunks as any);
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        a.click();
        URL.revokeObjectURL(a.href);
    } catch (e: any) {
        showToast(e?.message || t("toast.failed"), true);
    } finally {
        status.value = "";
        downloadProgress.value = null;
    }
}

async function download(it: any) {
    const url = `/api/ftp/download?id=${encodeURIComponent(conn.value.id)}&path=${encodeURIComponent(itemPath(it))}`;
    await saveFromUrl(url, it.name);
}

async function downloadFolder(it: any) {
    const url = `/api/ftp/download-folder?id=${encodeURIComponent(conn.value.id)}&path=${encodeURIComponent(itemPath(it))}`;
    await saveFromUrl(url, `${it.name}.zip`, t("files.packing"));
}
</script>

<style scoped>
.conn-list-wrap {
    padding: 24px;
    max-width: 900px;
    margin: 0 auto;
    width: 100%;
}
.conn-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 14px 16px;
    border: 1px solid var(--line); /* taste-skill-ignore */
    border-radius: var(--radius);
    background: var(--surface);
    margin-bottom: 10px;
}
.conn-card-info {
    flex: 1;
}
.conn-card-actions {
    display: flex;
    gap: 8px;
}
.search-box {
    display: flex;
    align-items: center;
    gap: 6px;
}
.search-input {
    width: 240px;
}
.filter-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 10px;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: var(--surface);
    font-size: 12px;
}
.hl {
    background: rgba(0, 220, 130, 0.22);
    color: #eafff6;
    border-radius: 3px;
    padding: 0 2px;
}
.path-cell {
    max-width: 340px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
@media (max-width: 640px) {
    .search-box {
        width: 100%;
    }
    .search-input {
        flex: 1;
        width: auto;
        min-width: 0;
    }
}
</style>
