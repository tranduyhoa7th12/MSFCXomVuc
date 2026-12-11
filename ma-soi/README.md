# Ma Sói Online

Cần Node.js 18 trở lên. Không cần `npm install`.

```bash
node server.js            # mở http://localhost:3000
PORT=8080 node server.js  # đổi cổng
```

Thử một mình: mở 6 tab, mỗi tab đặt một tên.

**Avt:** chọn con vật có sẵn hoặc bấm 📷 để tải ảnh (tự thu nhỏ còn 64×64). Chọn trước khi vào phòng.

Đầu ván hiện thẻ vai (chạm vào "Vai: …" để xem lại). Hết ván hiện bảng tổng kết diễn biến và vai của mọi người.

## Chơi với bạn bè
- **Cùng Wi-Fi:** bạn bè mở `http://<IP-máy-bạn>:3000`.
- **Khác mạng:** đưa mã lên GitHub rồi tạo **Web Service** trên Render
  (Build: `npm install`, Start: `node server.js`).
  Không dùng Cloudflare Quick Tunnel (`trycloudflare.com`) vì nó không hỗ trợ Server-Sent Events mà game này cần.

Chỉ chạy **một** tiến trình máy chủ. Dữ liệu nằm trong bộ nhớ, khởi động lại là mất các phòng.

## Luật đang áp dụng
| Số người | Sói | Tiên tri | Bảo vệ | Phù thủy | Thợ săn | Dân làng |
|---|---|---|---|---|---|---|
| 6 | 1 | 1 | 1 | 1 | 1 | 1 |
| 7 | 2 | 1 | 1 | 1 | 1 | 1 |
| 8 | 2 | 1 | 1 | 1 | 1 | 2 |
| 9 | 2 | 1 | 2 | 1 | 1 | 2 |
| 10 | 2 | 1 | 2 | 1 | 1 | 3 |

- Bảo vệ được tự bảo vệ, không được bảo vệ một người hai đêm liền.
- Khi có 2 Bảo vệ: mỗi người chọn riêng, không biết nhau, được phép chọn trùng.
- Sói chọn khác nhau: lấy người nhiều phiếu nhất, hòa thì ngẫu nhiên.
- Phù thủy có 1 bình cứu và 1 bình độc, được tự cứu, được dùng cả hai trong một đêm
  (bấm **Cứu** trước hoặc **Đầu độc** trước đều được, xong bấm **Xong**).
- Thợ săn bị đầu độc thì không được bắn.
- Số phiếu hiện trực tiếp, hết lượt công bố ai bầu ai; hòa hoặc đa số "Bỏ qua" thì không ai chết.
- Người chết không lộ vai cho đến hết ván, và chỉ chat được với người chết khác.
- Sói thắng khi số Sói bằng hoặc nhiều hơn số người còn lại.

## Sửa ở đâu
- `game.js`: luật, thời gian (`SECONDS`), bộ vai (`ROLE_SETS`).
- `server.js`: phòng và kết nối.
- `public/index.html`: giao diện.
