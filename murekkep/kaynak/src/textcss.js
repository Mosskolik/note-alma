// Metin katmanının görünüşü: hem ekranda hem dışa aktarmada aynı kurallar kullanılır.
export const TEXT_CSS = `
.text-layer { box-sizing: border-box; width: 794px; padding: 66px 56px 40px 86px; font-family: 'Segoe UI', 'Noto Sans', Ubuntu, Roboto, Arial, sans-serif; font-size: 17px; line-height: 32px; color: #1e292d; outline: none; white-space: pre-wrap; word-wrap: break-word; overflow: hidden; caret-color: #0d7f74; }
.text-layer.dark { color: #e3e8e9; }
.text-layer p, .text-layer div { margin: 0; }
.text-layer h1, .text-layer h2, .text-layer h3 { margin: 0; line-height: 32px; }
.text-layer ul, .text-layer ol { margin: 0; padding-left: 28px; }
.text-layer font[size="1"] { font-size: 11px; } .text-layer font[size="2"] { font-size: 13px; } .text-layer font[size="3"] { font-size: 17px; }
.text-layer font[size="4"] { font-size: 20px; } .text-layer font[size="5"] { font-size: 24px; } .text-layer font[size="6"] { font-size: 30px; } .text-layer font[size="7"] { font-size: 40px; }
.text-layer ul.checklist { list-style: none; padding-left: 4px; }
.text-layer ul.checklist li { position: relative; padding-left: 30px; }
.text-layer ul.checklist li::before { content: ''; position: absolute; left: 2px; top: 7px; width: 16px; height: 16px; border: 2px solid #0d7f74; border-radius: 4px; box-sizing: border-box; background: transparent; cursor: pointer; }
.text-layer ul.checklist li[data-checked="true"] { text-decoration: line-through; color: #8a9599; }
.text-layer ul.checklist li[data-checked="true"]::before { background: #0d7f74; border-color: #0d7f74; }
.text-layer ul.checklist li[data-checked="true"]::after { content: ''; position: absolute; left: 7px; top: 9px; width: 5px; height: 9px; border: solid #fff; border-width: 0 2px 2px 0; transform: rotate(45deg); }
.text-layer.pdf-page { padding: 24px 28px; }
.text-layer.blank-page { padding: 48px 56px; }
`;
