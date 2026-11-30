# 📦 Gestion de Stock (Stock Management System)

A full-stack Stock Management System designed to manage products, categories, suppliers, and inventory movements efficiently.  
Built using modern web technologies with scalability and clean architecture in mind.

---

## ✨ Features

- Product CRUD (Create, Read, Update, Delete)
- Category management
- Supplier management
- Stock In / Stock Out tracking
- Automatic stock quantity calculation
- User authentication with JWT
- Role-based access control (Admin / Staff)
- Responsive user interface

---

## 🧰 Tech Stack

### Frontend
- React.js
- Tailwind CSS
- Bootstrap
- Axios
- React Router

### Backend
- Node.js
- Express.js
- MongoDB
- Mongoose
- JWT Authentication
- bcrypt

---

## 🗂️ Project Structure



## إعداد الاتصال عبر الشبكة المحلية

جميع طلبات API وصور المنتجات وشعارات الفواتير تستخدم المتغير `API_BASE_URL` في `src/config/api.js`. غيّر العنوان في هذا الملف فقط، مثل:

```js
export const API_BASE_URL = (
  import.meta.env?.VITE_API_URL || 'http://192.168.1.20:7000'
).replace(/\/+$/, '');
```

- استخدم عنوان IPv4 لحاسوب الخادم الذي يشغّل BackEnd، وليس عنوان جهاز التوجيه أو جهاز الزبون.
- المنفذ في العنوان يجب أن يطابق `PORT` الخاص بالخادم. الواجهة تستخدم المنفذ 7000 افتراضيًا؛ إذا لم يكن `PORT` مضبوطًا، يبدأ الخادم الحالي على المنفذ 5000.
- إذا كنت تستخدم `VITE_API_URL` في ملف بيئة Vite، فإن قيمته تتقدم على العنوان الافتراضي في الملف. غيّر تلك القيمة بدلًا من العنوان الافتراضي.
- أعد تشغيل `npm run dev` بعد تغيير العنوان. وللنسخة المبنية، أعد تشغيل `npm run build` ثم شغّل النسخة الجديدة.
- شغّل الواجهة والخادم على الحاسوب نفسه، واجعل الأجهزة متصلة بالشبكة المحلية نفسها. إعدادا `dev` و`preview` يسمحان بالاتصال من الشبكة. افتح من الأجهزة الأخرى `http://192.168.1.20:5173` أثناء التطوير، أو المنفذ الذي يظهره Vite إذا كان 5173 مستخدمًا؛ المنفذ الافتراضي للمعاينة هو 4173.
