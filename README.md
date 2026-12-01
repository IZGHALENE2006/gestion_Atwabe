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

تستخدم جميع طلبات API وصور المنتجات وشعارات الفواتير المتغير `API_BASE_URL` في `src/config/api.js`.
افتراضيًا يتبع عنوان الخادم عنوان الحاسوب الذي فُتحت منه الواجهة، على المنفذ 7000:

- عند فتح الواجهة عبر `http://localhost:5173` تتصل بـ `http://localhost:7000`.
- عند فتحها عبر `http://192.168.1.20:5173` تتصل بـ `http://192.168.1.20:7000`.
- إذا كان الخادم على حاسوب أو منفذ مختلف، اضبط `VITE_API_URL=http://192.168.1.20:7001` في بيئة Vite؛ لهذه القيمة الأولوية.
- المنفذ يجب أن يطابق `PORT` الخاص بالخادم. الواجهة تستخدم 7000 افتراضيًا، والخادم يبدأ على 5000 إذا لم يكن `PORT` مضبوطًا.
- أعد تشغيل `npm run dev` بعد تغيير متغيرات البيئة، أو أعد بناء النسخة عبر `npm run build` عند استعمال نسخة مبنية.
- شغّل الواجهة والخادم على الحاسوب نفسه، واجعل الأجهزة متصلة بالشبكة المحلية نفسها. إعدادا `dev` و`preview` يسمحان بالاتصال من الشبكة. استخدم عنوان حاسوب الخادم، والمنفذ الذي يظهره Vite (افتراضيًا 5173 للتطوير و4173 للمعاينة).

أرقام العمليات تُنشأ بواسطة `shared/requestId.js`، الذي يعمل محليًا وعبر HTTP داخل الشبكة ويحافظ على صيغة UUID v4 ومنع تكرار العمليات.
