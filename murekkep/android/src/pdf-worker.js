// PDF okuyucu iş parçacığı: önce eski WebView tamamlamaları, sonra pdf.js'in (legacy) iş parçacığı.
import './eski-webview.js';
export * from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
