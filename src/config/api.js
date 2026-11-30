// غيّر localhost إلى عنوان حاسوب الخادم داخل الشبكة المحلية.
// مثال: http://192.168.1.20:7000
// إذا كان VITE_API_URL مضبوطًا في بيئة التشغيل، تكون له الأولوية.
export const API_BASE_URL = (
  import.meta.env?.VITE_API_URL || 'http://10.93.220.6:7000'
).replace(/\/+$/, '');
