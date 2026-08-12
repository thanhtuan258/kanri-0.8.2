# Patch notes — relative due date countdown + Windows MSI workflow

Áp trên `kanri-app-v0.8.2`.

## 1. Bug: relative countdown không cập nhật khi sang ngày mới

### Nguyên nhân trong source gốc

`components/kanban/Card.vue`, computed `getFormattedDueDate` và `dueDateOverdue`
đều gọi `new Date()` trực tiếp. `Date.now()` không phải reactive dependency của
Vue → computed không có gì để invalidate, chỉ chạy lại khi card re-render
(mở board, sửa card, kéo thả). App để mở qua đêm thì label kẹt nguyên.

Hai lỗi phụ đi kèm trong code cũ:

- Quy đổi ngày `hours % 24 > 12 ? Math.ceil(hours / 24) : Math.floor(hours / 24)`
  đo từ thời điểm hiện tại chứ không từ đầu ngày → 23:00 hôm nay tới 08:00 ngày
  mai ra "in 0 day". Phần `% 24` cũng khiến chênh 3 ngày 13 giờ bị làm tròn
  thành 4 ngày trong khi 3 ngày 11 giờ ra 3 ngày.
- Typo `` return `in ${seconds}s}` `` — thừa dấu `}` trong chuỗi trả về.
- Chuỗi hiển thị hardcode tiếng Anh dù app có i18n 9 ngôn ngữ.

### File thêm mới

**`composables/useLiveTime.ts`** — đồng hồ reactive dùng chung (module-scoped
ref, không phải mỗi card một timer). Tick khi:

1. Mỗi giây, chỉ khi cửa sổ đang hiển thị (`visibilitychange` tắt interval khi ẩn).
2. Đúng 00:00:05 ngày kế tiếp — timer canh mốc nửa đêm, tự re-arm.
3. Window `focus` / document visible trở lại.

Mục (3) bắt buộc phải có: `setTimeout` không fire đúng hạn qua suspend/hibernate,
nên laptop đóng nắp qua đêm mà chỉ dựa vào timer thì vẫn hiển thị sai lúc mở lại.

> Cố ý **không** đặt tên `useNow` — `@vueuse/nuxt` đã auto-import sẵn một
> composable tên `useNow`, trùng tên sẽ xung đột.

**`utils/dueDateUtils.ts`** — `startOfDay`, `calendarDaysUntil`,
`isDueDateOverdue`, `formatRelativeDueDate`, `formatAbsoluteDueDate`.
Diff tính theo ngày lịch (`Math.round` trên chênh lệch `startOfDay`), tự xử lý
DST. Format dùng `Intl.RelativeTimeFormat` với `numeric: "auto"` nên ra
"tomorrow" / "in 4 days" / "2 days ago" và tự dịch theo locale hiện tại của
`@nuxtjs/i18n` — không cần thêm key dịch vào 9 file locale.
Có map `pt_br → pt-BR`, `zh_cn → zh-CN` cho đúng BCP 47.

**`utils/dueDateUtils.spec.ts`** — test vitest, gồm case regression đúng mốc
23:59:59 → 00:00:01.

### File sửa

**`components/kanban/Card.vue`**

- Thêm import `useLiveTime`, `formatRelativeDueDate`, `formatAbsoluteDueDate`,
  `isDueDateOverdue`; thêm `const { locale } = useI18n();` và `const now = useLiveTime();`
- `getFormattedDueDate` và `dueDateOverdue` rút gọn còn vài dòng, nhận
  `now.value` làm tham số → computed tự invalidate.

`components/modal/EditCard.vue` không cần sửa: modal chỉ hiển thị ngày tuyệt đối
qua `dateToLocalFormat`, không có countdown.

### Thay đổi hiển thị so với bản cũ

| Tình huống | Trước | Sau |
|---|---|---|
| Đúng 1 ngày nữa | `in 1 day` | `tomorrow` |
| Hôm qua | `1 day ago` | `yesterday` |
| 23:00 → 08:00 mai | `in 0 day` (sai) | `tomorrow` |
| Locale `de` | `in 4 days` | `in 4 Tagen` |

Nếu muốn giữ nguyên chuỗi cũ, đổi `numeric: "auto"` thành `numeric: "always"`
trong `utils/dueDateUtils.ts`.

## 2. GitHub Action build MSI

**`.github/workflows/build_windows_msi.yml`**

Trigger: push `main` / nhánh `fix/**`, push tag `v*` hoặc `app-v*`, và
`workflow_dispatch` (có checkbox tạo draft release).

Luồng: checkout → setup-node lts + cache yarn → Rust stable (target
`x86_64-pc-windows-msvc`) → `Swatinem/rust-cache` → `yarn install --frozen-lockfile`
→ `yarn generate` → `tauri-action@v0` với `--bundles msi` → gom `.msi` → upload artifact.

Lưu ý đã xử lý:

- `src-tauri/tauri.conf.json` **không có** `beforeBuildCommand`, nên phải chạy
  `yarn generate` thủ công trước `tauri-action`, đúng như `release.yml` sẵn có.
- `bundle.targets` trong config là `"all"`; cờ CLI `--bundles msi` override để
  chỉ ra MSI, không build NSIS.
- Chỉ tạo GitHub Release khi push tag hoặc tick `draft_release`, còn lại chỉ
  upload artifact — tránh spam release mỗi lần push.
- `tauri-action` tự tải WiX Toolset, không cần cài thêm gì trên runner.

### Lấy file MSI

Actions → **Build Windows MSI** → run → mục **Artifacts** →
`kanri-windows-msi-<sha>`.

Muốn ra release kèm MSI:

```bash
git tag app-v0.8.3
git push origin app-v0.8.3
```

Build lần đầu ~15–20 phút (compile Rust). Các lần sau cache còn ~5 phút.

MSI chưa ký số → Windows SmartScreen sẽ cảnh báo khi cài. Muốn ký thì điền
`certificateThumbprint` / `timestampUrl` trong `src-tauri/tauri.conf.json`
(mục `bundle.windows`) và import cert vào runner.

## 3. Sort card theo due date (tính năng mới)

Kanri gốc **không có** sort card — chức năng sort duy nhất trong app là sort
danh sách board ở `pages/index.vue`. Thứ tự card hoàn toàn thủ công qua kéo thả.

### Đã thêm

- `utils/dueDateUtils.ts`: hàm `sortCardsByDueDate(cards, direction)` — thuần,
  không mutate mảng gốc. Card **không có due date luôn xuống cuối** bất kể
  chiều sort; `Array.prototype.sort` ổn định nên các card này giữ nguyên thứ tự
  thủ công tương đối với nhau. Due date không parse được coi như không có.
- `pages/kanban/[id].vue`: nút **Sort by due date** trên toolbar (cạnh Edit Tags),
  bấm ra `ModalConfirmation` rồi sort **toàn bộ column của board** cùng lúc.
- i18n `pages.kanban.sortByDueDate` + `sortByDueDateConfirmation` cho cả 9 ngôn ngữ.

Hiện chỉ sort tăng dần (gần nhất lên đầu). Muốn thêm chiều ngược thì hàm đã hỗ
trợ sẵn `sortCardsByDueDate(cards, "desc")`, chỉ cần thêm một nút/menu item nữa.

Lưu ý: thao tác này ghi đè thứ tự thủ công của **mọi** column và không có undo —
đó là lý do có bước xác nhận.

## 4. Archive card (tính năng mới)

### Thiết kế

Card được archive sẽ bị **gỡ hẳn khỏi `column.cards`** và chuyển sang mảng
`board.archivedCards`. Cách này tránh được vấn đề lớn nhất của phương án
"đánh dấu `archived: true` rồi filter khi render": `vue3-smooth-dnd` dùng index
của mảng hiển thị để tính vị trí thả, nếu mảng hiển thị khác mảng dữ liệu thì
kéo thả sẽ đặt card sai chỗ. Badge đếm số card cũng tự đúng, không phải sửa gì.

Type mới trong `types/kanban-types.d.ts`:

```ts
export declare interface ArchivedCard {
  archivedAt: Date | string;
  card: Card;          // lưu nguyên vẹn -> khôi phục không mất dữ liệu
  columnId: string;
  columnTitle: string; // giữ tên để hiển thị kể cả khi column bị xoá
}
```

### Đã thêm / sửa

- `types/kanban-types.d.ts`: `ArchivedCard` + `Board.archivedCards`.
- `types/json-schemas.ts`: `kanriArchivedCardSchema`, thêm `archivedCards` vào
  `kanriBoardSchema` để import/export JSON không rớt archive. Tiện thể bổ sung
  `isDueDateCounterRelative` và `isDueDateCompleted` vào `kanriCardSchema` —
  hai field này có trong type `Card` nhưng schema cũ thiếu, nên import xong là mất.
- `components/kanban/Card.vue`: thêm mục **Archive card** vào menu chuột phải
  (giữa Duplicate và Delete), emit `archiveCard`.
- `components/kanban/Column.vue`: forward event lên page.
- `components/modal/Archive.vue` (mới): danh sách card đã archive, mới nhất lên
  đầu, có ô tìm kiếm theo tên card / tên column, nút khôi phục và xoá vĩnh viễn
  từng card, nút làm rỗng archive. Thời điểm archive hiển thị dạng tương đối
  ("2 days ago") dùng chung `useLiveTime` nên cũng tự cập nhật.
- `pages/kanban/[id].vue`: nút **Archive** trên toolbar kèm badge đếm số lượng,
  các handler `archiveCard` / `restoreArchivedCard` / `deleteArchivedCard` /
  `clearArchive`.
- i18n: `pages.kanban.archive`, `components.kanban.card.archiveCardAction`,
  `modals.archive.*` cho cả 9 ngôn ngữ.

### Chi tiết cần biết

- Khôi phục sẽ đưa card về **cuối column gốc** (khớp theo `columnId`). Nếu column
  đó đã bị xoá thì card rơi vào column đầu tiên, để không bao giờ bị kẹt trong
  archive. Nếu board không còn column nào thì nút khôi phục không làm gì.
- Trong modal, index của từng entry được mang theo cùng item khi lọc/sắp xếp,
  nên tìm kiếm rồi bấm khôi phục vẫn đúng card.
- Archive là **theo từng board**, không dùng chung toàn app.
- Board cũ không có field `archivedCards` vẫn chạy bình thường (`?? []` ở mọi chỗ đọc).

## 5. Test local

```bash
yarn install
yarn dev            # hoặc: yarn tauri dev
npx vitest run utils/dueDateUtils.spec.ts
```

Test tay không cần chờ nửa đêm: đổi giờ hệ thống sang 23:59, tạo card due ngày
mai → label phải tự nhảy sang `tomorrow` khi qua 00:00. Test resume-from-sleep:
đóng nắp máy qua đêm, mở lại → label phải đúng ngay lập tức.
