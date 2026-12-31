# Ma Sói Online

Cần Node.js 18 trở lên. Không cần `npm install`.

```bash
node server.js            # mở http://localhost:3000
PORT=8080 node server.js  # đổi cổng
```

Thử một mình: mở 4 tab (Tiến lên), 5 tab (Sâm lốc) hoặc 6 tab (Ma Sói), mỗi tab đặt một tên.

**Avt:** chọn con vật có sẵn hoặc bấm 📷 để tải ảnh (tự thu nhỏ còn 64×64). Chọn trước khi vào phòng.

Đầu ván hiện thẻ vai (chạm vào "Vai: …" để xem lại). Hết ván hiện bảng tổng kết diễn biến và vai của mọi người.

**Kick:** chủ phòng kick được bất kỳ ai ở phòng chờ hoặc khi hết ván. Giữa ván chỉ kick được người mất kết nối.
Chủ phòng mất kết nối hơn 30 giây thì quyền được chuyển cho người khác.

## Chơi với bạn bè
- **Cùng Wi-Fi:** bạn bè mở `http://<IP-máy-bạn>:3000`.
- **Khác mạng:** đưa mã lên GitHub rồi tạo **Web Service** trên Render
  (Build: `npm install`, Start: `node server.js`).
  Không dùng Cloudflare Quick Tunnel (`trycloudflare.com`) vì nó không hỗ trợ Server-Sent Events mà game này cần.

Chỉ chạy **một** tiến trình máy chủ. Dữ liệu nằm trong bộ nhớ, khởi động lại là mất các phòng.

## Chọn game theo số người
| Số người | Game |
|---|---|
| 4 | Tiến lên miền Nam |
| 5 | Sâm lốc |
| 6–10 | Ma Sói |

Chủ phòng bấm Bắt đầu, hệ thống tự chọn game theo số người đang online. Điểm game bài cộng dồn qua các ván trong cùng phòng.

### Tiến lên miền Nam (4 người, mỗi người 13 lá)
- Thứ tự: 3 < 4 < ... < K < A < 2; chất: bích < chuồn < rô < cơ.
- Bộ bài: lẻ, đôi, sám, tứ quý, sảnh (từ 3 lá liên tiếp, không có 2), đôi thông (từ 3 đôi liên tiếp, không có 2).
- Đánh cùng loại và lớn hơn. Đã bỏ lượt thì phải đợi vòng sau. Mọi người bỏ hết thì người đánh cuối đánh đầu vòng mới.
- Chặt heo: tứ quý và 3 đôi thông chặt 1 heo; tứ quý và 4 đôi thông chặt cả đôi heo; 4 đôi thông chặt được cả tứ quý và 3 đôi thông.
- Ván đầu tiên người giữ 3♠ đánh trước và phải đánh kèm 3♠. Các ván sau người thắng ván trước đánh trước.
- Ván kết thúc khi có người hết bài. Mỗi người còn lại bị trừ theo số lá còn trên tay (cóng, tức chưa đánh lá nào, bị trừ gấp đôi), người thắng nhận tổng điểm đó.
- Mỗi lượt 45 giây, quá giờ tự bỏ lượt (hoặc đánh lá nhỏ nhất nếu đang đánh đầu vòng).

### Sâm lốc (5 người, mỗi người 10 lá)
- Thứ tự: 3 < 4 < ... < K < A < 2. **Không so chất**: cùng số thì không đè được.
- Bộ bài: lẻ, đôi, sám, tứ quý, sảnh (từ 3 lá liên tiếp, không có 2). Không có đôi thông. Đánh cùng loại, cùng độ dài và lớn hơn.
- Chỉ **tứ quý** mới chặt được: chặt 1 quân 2 lẻ hoặc chặt tứ quý nhỏ hơn. Người bị chặt trả ngay 15 lá (chặt heo) hoặc 10 lá (chặt tứ quý).
- **Không được hết bài bằng quân 2** (thối 2): ai đánh quân 2 cuối cùng thì ván dừng và người đó trả mỗi người 10 lá.
- Ván kết thúc khi có người hết bài. Mỗi người còn lại trả số lá còn trên tay (cóng, tức chưa đánh lá nào, trả 15 lá), cộng 5 lá cho mỗi quân 2 còn kẹt trên tay.
- Người đánh đầu ván 1 là ngẫu nhiên, các ván sau là người thắng ván trước. Mỗi lượt 40 giây.
- Chưa có báo sâm, ăn trắng, báo 1 và đền làng.

### Chung
Người mất kết nối thì đến lượt chỉ chờ 4 giây rồi hệ thống đánh thay. Chủ phòng kick người mất kết nối giữa ván thì ván bài bị huỷ, không tính điểm.

## Luật Ma Sói (6 người trở lên)

| Số người | Sói | Tiên tri, Bảo vệ, Phù thủy, Thợ săn | Già làng | Thần tình yêu | Dân làng |
|---|---|---|---|---|---|
| 6 | 1 | mỗi vai 1 | | | 1 |
| 7 | 2 | mỗi vai 1 | | | 1 |
| 8 | 2 | mỗi vai 1 | 1 | | 1 |
| 9 | 2 | mỗi vai 1 | 1 | 1 | 1 |
| 10 | 3 | mỗi vai 1 | 1 | 1 | 1 |

- Già làng chịu được 1 lần Sói cắn. Bị treo cổ thì phe dân mất hết kỹ năng; chết vì độc hoặc bị bắn thì không phạt.
- Thần tình yêu ghép đôi trong đêm đầu. Một người chết thì người kia chết theo, hai người không được bỏ phiếu nhau.
  Không có phe cặp đôi.
- Bảo vệ được tự bảo vệ, không được bảo vệ một người hai đêm liền.
- Sói chọn khác nhau: lấy người nhiều phiếu nhất, hòa thì ngẫu nhiên.
- Phù thủy có 1 bình cứu và 1 bình độc, được tự cứu, được dùng cả hai trong một đêm
  (bấm **Cứu** trước hoặc **Đầu độc** trước đều được, xong bấm **Xong**).
- Thợ săn bị đầu độc thì không được bắn.
- Số phiếu hiện trực tiếp, hết lượt công bố ai bầu ai; hòa hoặc đa số "Bỏ qua" thì không ai chết.
- Người chết không lộ vai cho đến hết ván, và chỉ chat được với người chết khác.
- Sói thắng khi số Sói bằng hoặc nhiều hơn số người còn lại.

## Sửa ở đâu
- `cards.js`: luật Tiến lên và Sâm lốc (có sẵn cả Phỏm nhưng chưa dùng).
- `game.js`: luật, thời gian (`SECONDS`), bộ vai (`ROLE_SETS`).
- `server.js`: phòng và kết nối.
- `public/index.html`: giao diện.
