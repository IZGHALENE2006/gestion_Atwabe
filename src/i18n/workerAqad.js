export const workerAqadArabic = {
  title: 'عقاد المحل', fabric: 'نوع الثوب', chooseFabric: 'اختر ثوبًا من المخزون', colors: 'الألوان وعدد الحبات',
  colorHint: 'اختر الألوان المطلوبة، ثم أدخل عدد الحبات لكل لون.', chooseColor: 'اختيار اللون {{name}}', quantity: 'عدد الحبات',
  rateTitle: 'تسعيرة العقاد', rateQuantity: 'عدد الحبات المرجعي', rateAmount: 'أجرة هذا العدد (درهم)',
  rateHint: 'مثلًا: 40 حبة مقابل 10 دراهم. يمكنك تغيير العدد والأجرة، أو إدخال حبة واحدة وثمنها.',
  perPiece: 'أجرة الحبة', totalQuantity: 'مجموع الحبات', totalWage: 'أجرة العمل كاملة',
  rateLabel: '{{count}} حبة مقابل {{amount}}', assigned: 'المسند', completed: 'المنجز', remaining: 'المتبقي',
  complete: 'تحديد الألوان والحبات المنجزة', completeHint: 'أدخل المنجز من كل لون. اترك الألوان التي لم تُنجز فارغة.',
  completionQuantity: 'المنجز الآن من {{name}}', historyColor: '{{name}}: {{count}} حبة',
  loadFailed: 'تعذر تحميل الأثواب وألوانها. حدّث القائمة وحاول مجددًا.', emptyColors: 'لا توجد ألوان مسجّلة لهذا الثوب.',
};
export const workerAqadFrench = {
  title: 'Aâkad du magasin', fabric: 'Type de tissu', chooseFabric: 'Choisir un tissu du stock', colors: 'Couleurs et nombre de boutons',
  colorHint: 'Choisissez les couleurs puis indiquez le nombre de boutons pour chacune.', chooseColor: 'Choisir la couleur {{name}}', quantity: 'Nombre de boutons',
  rateTitle: 'Tarif des aâkad', rateQuantity: 'Nombre de boutons de référence', rateAmount: 'Rémunération pour ce nombre (DH)',
  rateHint: 'Exemple : 40 boutons pour 10 DH. Modifiez le nombre et le montant, ou saisissez un bouton et son prix.',
  perPiece: 'Rémunération par bouton', totalQuantity: 'Nombre total de boutons', totalWage: 'Rémunération totale du travail',
  rateLabel: '{{count}} boutons pour {{amount}}', assigned: 'Confié', completed: 'Réalisé', remaining: 'Restant',
  complete: 'Couleurs et boutons réalisés', completeHint: 'Indiquez la réalisation de chaque couleur. Laissez les autres champs vides.',
  completionQuantity: 'Réalisé maintenant en {{name}}', historyColor: '{{name}} : {{count}} boutons',
  loadFailed: 'Impossible de charger les tissus et leurs couleurs. Actualisez puis réessayez.', emptyColors: 'Aucune couleur enregistrée pour ce tissu.',
};
export const workerAqadErrorsArabic = {
  chooseAqadFabric: 'اختر نوع الثوب من المخزون.', chooseAqadColors: 'اختر لونًا واحدًا على الأقل دون تكرار.',
  invalidAqadQuantity: 'أدخل عدد حبات صحيحًا موجبًا، بمجموع لا يتجاوز مليون حبة.',
  invalidAqadRateQuantity: 'أدخل عددًا مرجعيًا صحيحًا من حبة واحدة إلى مليون حبة.', invalidAqadRateAmount: 'أدخل أجرة صحيحة بخانتين عشريتين على الأكثر.',
  invalidAqadSection: 'تخص هذه البيانات أعمال المحل في قسم العقاد.', aqadColorsChanged: 'لم يعد أحد الألوان متاحًا. حدّث القائمة واختر من جديد.',
  chooseAqadCompleted: 'حدد الألوان وعدد الحبات المنجزة منها.', aqadExceedsRemaining: 'الكمية المنجزة تتجاوز المتبقي لأحد الألوان.',
};
export const workerAqadErrorsFrench = {
  chooseAqadFabric: 'Choisissez un tissu du stock.', chooseAqadColors: 'Choisissez au moins une couleur, sans doublon.',
  invalidAqadQuantity: 'Saisissez un nombre entier positif, pour un total maximal d’un million de boutons.',
  invalidAqadRateQuantity: 'Saisissez une référence de 1 à un million de boutons.', invalidAqadRateAmount: 'Saisissez une rémunération valide, avec au plus deux décimales.',
  invalidAqadSection: 'Ces informations concernent les aâkad du magasin.', aqadColorsChanged: 'Une couleur n’est plus disponible. Actualisez puis choisissez à nouveau.',
  chooseAqadCompleted: 'Indiquez les couleurs et les quantités réalisées.', aqadExceedsRemaining: 'La réalisation dépasse le restant d’une couleur.',
};
