export const workerTransferArabic = {
  action: 'تمرير إلى القسم التالي', title: 'تمرير العمل المنجز', hint: 'اختر العامل المستلم والقطع الجاهزة، وحدّد أجرة القطعة في المرحلة الجديدة.',
  from: 'من', to: 'إلى', worker: 'العامل المستلم', chooseWorker: 'اختر العامل المستلم', noWorkers: 'لا يوجد عامل نشط في القسم التالي. أضف عاملًا إلى هذا القسم أولًا.',
  pieces: 'القطع المراد تمريرها', selectAll: 'اختيار جميع القطع الجاهزة', clear: 'إلغاء الاختيار', selected: 'القطع المحددة: {{count}}',
  piece: 'القطعة رقم {{number}}', wholeWork: 'العمل كاملًا · {{count}} قطعة', ready: 'جاهزة للتمرير', unavailable: 'غير متاحة أو سبق إسنادها',
  empty: 'لا توجد قطع جاهزة من هذا العمل للتمرير. قد تكون قد أُسندت بالفعل أو تغيّرت حالة الطلب.',
  wage: 'أجرة القطعة في القسم التالي (درهم)', totalWage: 'الأجرة الإجمالية لهذا الإسناد', confirm: 'تأكيد التمرير', refresh: 'تحديث القطع المتاحة',
  loadFailed: 'تعذر تحميل بيانات التمرير. أعد المحاولة.', uncertain: 'تعذر التأكد من حفظ التمرير. أعد المحاولة بالبيانات نفسها أو حدّث القائمة للتحقق قبل تغييرها.',
  saved: 'تم تمرير العمل إلى {{section}} لدى {{name}}.', openWorker: 'فتح أعمال العامل المستلم',
};
export const workerTransferFrench = {
  action: 'Passer à l’étape suivante', title: 'Transmettre le travail réalisé', hint: 'Choisissez l’artisan destinataire, les pièces prêtes et la rémunération par pièce de la nouvelle étape.',
  from: 'De', to: 'Vers', worker: 'Artisan destinataire', chooseWorker: 'Choisir l’artisan destinataire', noWorkers: 'Aucun artisan actif dans la section suivante. Ajoutez d’abord un artisan à cette section.',
  pieces: 'Pièces à transmettre', selectAll: 'Toutes les pièces prêtes', clear: 'Tout désélectionner', selected: 'Pièces sélectionnées : {{count}}',
  piece: 'Pièce n° {{number}}', wholeWork: 'Travail complet · {{count}} pièces', ready: 'Prête à transmettre', unavailable: 'Indisponible ou déjà confiée',
  empty: 'Aucune pièce prête de ce travail. Les pièces ont peut-être déjà été confiées ou la commande a changé d’état.',
  wage: 'Rémunération par pièce à l’étape suivante (DH)', totalWage: 'Rémunération totale de cette affectation', confirm: 'Confirmer la transmission', refresh: 'Actualiser les pièces disponibles',
  loadFailed: 'Impossible de charger les données. Réessayez.', uncertain: 'La transmission n’a pas pu être confirmée. Réessayez avec les mêmes données ou actualisez la liste avant de les modifier.',
  saved: 'Travail transmis à {{name}} · {{section}}.', openWorker: 'Ouvrir les travaux du destinataire',
};
