export const workerSfifaArabic = {
  source: 'سفيفة من العمال', worker: 'العامل', chooseWorker: 'اختر العامل', chooseWork: 'اختر السفيفة المسندة إلى العامل',
  empty: 'لا توجد سفيفة متاحة بهذه السمكية لدى العمال.', unavailable: 'تعذر تحميل السفيفة المتاحة لدى العمال.',
  assignment: '{{family}} / {{code}} · {{meters}} م', saved: 'السفيفة المحفوظة مع الطلب', refresh: 'تحديث القائمة',
  hint: 'تُقتطع الأمتار من عمل العامل عند حفظ الطلب. تُحتسب أجرته على الكمية الأصلية، ويُضاف إلى المخزون عند الإنجاز ما لم يُستعمل في الطلبات فقط.',
  original: 'الطول الأصلي', used: 'المستعمل في الطلبات', expected: 'الصافي للمخزون', available: 'المتاح لطلبات جديدة', received: 'أُضيف إلى المخزون',
  balance: '{{original}} م − {{used}} م للطلبات = {{remaining}} م للمخزون',
  orderUsage: '{{meters}} م للطلب', unnamedClient: 'زبون غير محدّد',
  history: 'سجل استعمال السفيفة في الطلبات', reserve: 'استعمال في طلب', return: 'إرجاع من طلب', rollback: 'تراجع عن عملية غير مكتملة',
  entry: '{{before}} ← {{after}} م مستعملة في هذا الطلب', stockReturn: 'أُعيد إلى المخزون: {{meters}} م',
  completion: 'للمخزون: {{stock}} م · استُعمل في الطلبات: {{used}} م',
  completionHint: 'الكمية المدخلة هي الإنجاز الكامل، بما فيه الأمتار المستعملة في الطلبات. يُضاف إلى المخزون الصافي فقط، وتُحتسب الأجرة على الإنجاز الكامل.',
  returnSource: 'إرجاع من طلب فصالة',
};
export const workerSfifaFrench = {
  source: 'Sfifa chez les artisans', worker: 'Artisan', chooseWorker: 'Choisir l’artisan', chooseWork: 'Choisir son travail de sfifa',
  empty: 'Aucune sfifa de cette largeur n’est disponible chez les artisans.', unavailable: 'Impossible de charger la sfifa des artisans.',
  assignment: '{{family}} / {{code}} · {{meters}} m', saved: 'Sfifa enregistrée avec la commande', refresh: 'Actualiser la liste',
  hint: 'Les mètres sont prélevés du travail à la sauvegarde. La rémunération porte sur la quantité originale ; seul le métrage non utilisé par les commandes entre en stock à la réalisation.',
  original: 'Longueur originale', used: 'Utilisé par les commandes', expected: 'Net pour le stock', available: 'Disponible pour de nouvelles commandes', received: 'Entré en stock',
  balance: '{{original}} m − {{used}} m pour les commandes = {{remaining}} m pour le stock',
  orderUsage: '{{meters}} m pour la commande', unnamedClient: 'Client non renseigné',
  history: 'Utilisation dans les commandes', reserve: 'Utilisation dans une commande', return: 'Restitution d’une commande', rollback: 'Annulation d’une opération incomplète',
  entry: '{{before}} → {{after}} m utilisés par cette commande', stockReturn: 'Restitué au stock : {{meters}} m',
  completion: 'Stock : {{stock}} m · Utilisé par les commandes : {{used}} m',
  completionHint: 'Saisissez la réalisation totale, y compris les mètres utilisés par les commandes. Seul le net entre en stock ; la rémunération porte sur toute la réalisation.',
  returnSource: 'Retour d’une commande de confection',
};
export const workerSfifaErrorsArabic = {
  chooseWorkerSfifa: 'اختر العامل والسفيفة المسندة إليه.', chooseSfifaSource: 'اختر مصدرًا واحدًا للسفيفة.',
  sfifaWorkerUnavailable: 'السفيفة المختارة لدى العامل لم تعد متاحة. حدّث القائمة واختر من جديد.',
  insufficientWorkerSfifa: 'الأمتار المتاحة لدى العامل لا تكفي لهذا الطلب. حدّث القائمة وراجع الكمية.',
  sfifaWorkUsedInOrder: 'لا يمكن تعديل هذا العمل أو حذفه لأن سفيفته مستعملة في طلبات فصالة. يمكنك زيادة طوله أو تسجيل إنجازه.',
};
export const workerSfifaErrorsFrench = {
  chooseWorkerSfifa: 'Choisissez l’artisan et son travail de sfifa.', chooseSfifaSource: 'Choisissez une seule source de sfifa.',
  sfifaWorkerUnavailable: 'Cette sfifa n’est plus disponible chez cet artisan. Actualisez puis choisissez à nouveau.',
  insufficientWorkerSfifa: 'Le métrage disponible chez l’artisan ne suffit pas. Actualisez et vérifiez la quantité.',
  sfifaWorkUsedInOrder: 'Ce travail alimente des commandes et ne peut être modifié ni supprimé. Vous pouvez augmenter son métrage ou enregistrer sa réalisation.',
};
