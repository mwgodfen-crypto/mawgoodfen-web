// Extracted from the mobile app so both say exactly the same thing: code -> [Arabic, English].
type Labels = Record<string, readonly [string, string]>;
export const accountErrorText: Labels = {
 "OAUTH_CANCELLED": [
  "مفيش إذن من جوجل، فمسجلناش دخولك. جرّب تاني لو حابب.",
  "Google did not grant access, so you were not signed in. Try again if you like."
 ],
 "LINK_EXPIRED": [
  "اللينك ده اتستخدم قبل كده أو وقته خلص. اطلب واحد جديد.",
  "This link was already used or is too old. Ask for a new one."
 ],
 "LINK_FAILED": [
  "مقدرناش نفتح اللينك. اتأكد من النت ودوس عليه تاني.",
  "We could not open the link. Check your connection and tap it again."
 ],
 "OAUTH_FAILED": [
  "مقدرناش نفتح صفحة جوجل. اتأكد إن فيه متصفح على الجهاز وجرّب تاني.",
  "We could not open Google sign-in. Check that a browser is available and try again."
 ],
 "IDENTITY_LINKING_UNAVAILABLE": [
  "ربط الحساب بالطريقة دي مش متاح دلوقتي.",
  "This sign-in method cannot be linked right now."
 ],
 "manual_linking_disabled": [
  "ربط الحساب بالطريقة دي مش متاح دلوقتي.",
  "This sign-in method cannot be linked right now."
 ],
 "IDENTITY_LINKING_FAILED": [
  "مقدرناش نفتح صفحة ربط الحساب. جرّب تاني.",
  "We could not open the account linking page. Try again."
 ],
 "identity_already_exists": [
  "طريقة الدخول دي مربوطة بحساب بالفعل.",
  "This sign-in method is already linked to an account."
 ],
 "NETWORK": [
  "مفيش اتصال بالإنترنت أو الشبكة ضعيفة. جرّب تاني.",
  "No connection, or the network is too slow. Please try again."
 ],
 "REGISTRATION_DISABLED": [
  "إنشاء حسابات جديدة متوقف دلوقتي. جرّب تاني بعدين.",
  "New account registration is paused. Please try again later."
 ],
 "provider_disabled": [
  "الدخول بجوجل مش متفعّل لسه.",
  "Google sign-in is not switched on yet."
 ],
 "validation_failed": [
  "الدخول بجوجل مش متفعّل لسه.",
  "Google sign-in is not switched on yet."
 ],
 "invalid_credentials": [
  "راجع الإيميل وكلمة السر.",
  "Check your email and password."
 ],
 "email_not_confirmed": [
  "أكد إيميلك من رسالة التسجيل.",
  "Check your email for the sign-up code."
 ],
 "otp_expired": [
  "الكود غلط أو انتهت صلاحيته. اطلب كود جديد.",
  "That code is wrong or too old. Get a new one."
 ],
 "mfa_verification_failed": [
  "الكود غلط أو انتهت صلاحيته. اطلب كود جديد.",
  "That code is wrong or too old. Get a new one."
 ],
 "email_exists": [
  "الإيميل ده مستخدم في حساب تاني.",
  "This email is already used by another account."
 ],
 "user_already_exists": [
  "الإيميل ده مستخدم في حساب تاني.",
  "This email is already used by another account."
 ],
 "email_address_invalid": [
  "راجع عنوان الإيميل. جرّب إيميل تاني لو العنوان صح ولسه المشكلة موجودة.",
  "Check the email address. If it is correct, try a different one."
 ],
 "email_address_not_authorized": [
  "مقدرناش نبعت كود التأكيد للإيميل ده دلوقتي.",
  "We could not send a code to this email right now."
 ],
 "email_send_failed": [
  "مقدرناش نبعت كود التأكيد للإيميل ده دلوقتي.",
  "We could not send a code to this email right now."
 ],
 "signup_disabled": [
  "التسجيل بالإيميل مش متاح دلوقتي.",
  "Email sign-up is not available right now."
 ],
 "email_provider_disabled": [
  "التسجيل بالإيميل مش متاح دلوقتي.",
  "Email sign-up is not available right now."
 ],
 "phone_exists": [
  "الرقم ده مستخدم في حساب تاني.",
  "This number is already used by another account."
 ],
 "REAUTH_REQUIRED": [
  "محتاجين نتأكد إنه إنت. ابعتنالك كود على إيميلك.",
  "We need to confirm it is you. We will email you a code."
 ],
 "reauthentication_needed": [
  "محتاجين نتأكد إنه إنت. ابعتنالك كود على إيميلك.",
  "We need to confirm it is you. We will email you a code."
 ],
 "MFA_MISSING": [
  "مفيش تطبيق تحقق مفعّل على الحساب ده.",
  "No authenticator app is set up for this account."
 ],
 "mfa_factor_not_found": [
  "مفيش تطبيق تحقق مفعّل على الحساب ده.",
  "No authenticator app is set up for this account."
 ],
 "MFA_REQUIRED": [
  "كمّل خطوة التحقق عشان تدير حسابك.",
  "Complete the verification step to manage your account."
 ],
 "mfa_enroll_not_enabled": [
  "التحقق بخطوتين مش متاح حالياً.",
  "Two-step verification is not available right now."
 ],
 "MFA_UNAVAILABLE": [
  "التحقق بخطوتين مش متاح حالياً.",
  "Two-step verification is not available right now."
 ],
 "PASSKEY_CANCELLED": [
  "اتلغى طلب مفتاح المرور.",
  "The passkey request was cancelled."
 ],
 "PHOTO_INVALID": [
  "اختار صورة JPEG أو PNG سليمة.",
  "Pick a JPG or PNG photo."
 ],
 "429": [
  "محاولات كتير. استنى شوية وحاول تاني.",
  "Too many attempts. Wait a moment and try again."
 ],
 "over_request_rate_limit": [
  "محاولات كتير. استنى شوية وحاول تاني.",
  "Too many attempts. Wait a moment and try again."
 ],
 "over_sms_send_rate_limit": [
  "محاولات كتير. استنى شوية وحاول تاني.",
  "Too many attempts. Wait a moment and try again."
 ],
 "over_email_send_rate_limit": [
  "محاولات كتير. استنى شوية وحاول تاني.",
  "Too many attempts. Wait a moment and try again."
 ],
 "weak_password": [
  "اختار كلمة مرور جديدة وأقوى.",
  "Choose a new, stronger password."
 ],
 "same_password": [
  "اختار كلمة مرور جديدة وأقوى.",
  "Choose a new, stronger password."
 ],
 "FILE_SIZE": [
  "اختار ملف حجمه 5 ميجابايت أو أقل.",
  "Choose a file no larger than 5 MB."
 ],
 "FILE_TYPE": [
  "الملف ده مش من الأنواع اللي التطبيق بيفتحها.",
  "This app cannot open that file type."
 ],
 "DOCUMENT_REQUIRED": [
  "ارفع ورق توثيق المحل قبل ما تبعت الطلب.",
  "Add your store papers before sending the form."
 ],
 "CATEGORY_UNAVAILABLE": [
  "النوع ده مش متاح. اختار نوع تاني.",
  "This category is unavailable. Choose another."
 ],
 "APPLICATION_LOCKED": [
  "حالة طلبك اتغيّرت. افتح الطلب تاني عشان تشوفها.",
  "Your form changed. Open it again to see the update."
 ],
 "DELETION_RETRY": [
  "الحذف لسه ما اكتملش. حاول تاني من حسابك.",
  "We could not delete your account. Try again from your account page."
 ],
 "AUTH_REQUIRED": [
  "سجّل دخولك تاني.",
  "Please sign in again."
 ],
 "bad_jwt": [
  "سجّل دخولك تاني.",
  "Please sign in again."
 ],
 "session_not_found": [
  "سجّل دخولك تاني.",
  "Please sign in again."
 ],
 "CONFIGURATION": [
  "خدمة الحسابات مش متاحة في النسخة دي.",
  "You cannot sign in on this version of the app."
 ]
};
export const interactionErrorText: Labels = {
 "DELIVERY_INVALID_ETA": [
  "اكتب مدة من دقيقة لحد 7 أيام.",
  "Enter a duration from one minute to seven days."
 ],
 "DELIVERY_ETA_REQUIRED": [
  "حدّد وقت الوصول المتوقع قبل ما تبدأ التوصيل.",
  "Set the estimated arrival before starting delivery."
 ],
 "DELIVERY_CODE_INVALID": [
  "الكود غلط. اتأكد من الكود اللي ظاهر عند العميل.",
  "Incorrect code. Check the code shown in the customer’s app."
 ],
 "DELIVERY_CODE_RENEW": [
  "اطلب من العميل يطلع كود تسليم جديد.",
  "Ask the buyer to get a new delivery code."
 ],
 "SUPPORT_PAUSED": [
  "فتح طلبات دعم جديدة متوقف مؤقتًا.",
  "New support requests are paused."
 ],
 "SUPPORT_LIMIT": [
  "وصلت للحد المسموح من طلبات الدعم أو الردود.",
  "You reached the support ticket or reply limit."
 ],
 "SUPPORT_FORBIDDEN": [
  "طلب الدعم ده مش متاح.",
  "You cannot open this support request. Add your account details to contact support."
 ],
 "CHAT_CLOSED": [
  "المحادثة مقفولة حالياً.",
  "This chat is closed."
 ],
 "CHAT_RATE_LIMIT": [
  "استنى شوية قبل إرسال رسائل جديدة.",
  "Wait a moment before sending more messages."
 ],
 "CHAT_PHOTO_REQUIRED": [
  "ارفع الصورة قبل الإرسال.",
  "Upload the photo before sending."
 ],
 "RESERVATION_EXISTS": [
  "فيه حجز مفتوح للطلب ده.",
  "This request already has a booking."
 ],
 "RESERVATION_LOCKED": [
  "الحجز اتغير. حدّث الصفحة.",
  "The booking changed. Refresh and try again."
 ],
 "RESERVATION_LOCATION": [
  "مفيش فرع متاح للاستلام.",
  "No pickup branch is available."
 ],
 "INVALID_RESERVATION": [
  "المدة دي غير متاحة للحجز.",
  "You cannot book this part for that long."
 ],
 "REVIEW_INELIGIBLE": [
  "تقدر تقيّم المحل بعد ما تستلم طلبك.",
  "You can leave a review after you get the part."
 ],
 "PUSH_PERMISSION": [
  "اسمح بالإشعارات من إعدادات الجهاز.",
  "Allow notifications in your device settings."
 ],
 "PUSH_CONFIG": [
  "تنبيهات الموبايل مش شغّالة في النسخة دي.",
  "Phone alerts are not available in this version of the app."
 ]
};
export const eventLabelText: Labels = {
 "admin_notice": [
  "رسالة من إدارة التطبيق",
  "Message from Mawgood Fen"
 ],
 "support_reply": [
  "رد جديد من الدعم",
  "Support replied"
 ],
 "chat_message": [
  "رسالة جديدة",
  "New message"
 ],
 "matched_request": [
  "طلب مناسب لمحلك",
  "A request matches your store"
 ],
 "urgent_stock": [
  "رد على طلبك العاجل",
  "Urgent stock update"
 ],
 "new_offer": [
  "عرض جديد",
  "New offer"
 ],
 "boost_active": [
  "الترويج اشتغل: طلبك بيظهر الأول",
  "Boost is live: your request now shows first"
 ],
 "boost_rejected": [
  "مقدرناش نأكد دفع الترويج",
  "We could not confirm your boost payment"
 ],
 "seller_payment_approved": [
  "وصلنا تحويلك واتفعّل طلبك",
  "Your transfer is confirmed and active"
 ],
 "seller_payment_rejected": [
  "مقدرناش نأكد تحويلك. شوف السبب",
  "We could not confirm your transfer. See why"
 ],
 "part_radar": [
  "رادار القطع: لقينا قطعتك",
  "Part Radar: your part is available"
 ],
 "offer_updated": [
  "عرض اتحدث",
  "Offer updated"
 ],
 "offer_withdrawn": [
  "عرض اتسحب",
  "Offer withdrawn"
 ],
 "offer_expired": [
  "وقت العرض خلص",
  "Offer expired"
 ],
 "request_expired": [
  "البحث انتهى",
  "Request expired"
 ],
 "store_availability": [
  "توفر المحل اتغير",
  "Store availability changed"
 ],
 "reservation_requested": [
  "طلب حجز جديد",
  "New booking request"
 ],
 "reservation_extension_requested": [
  "العميل طلب تمديد الحجز",
  "Buyer asked for more time"
 ],
 "reservation_extension_approved": [
  "وقت الحجز اتزاد",
  "Booking time extended"
 ],
 "reservation_extension_denied": [
  "طلب التمديد اترفض",
  "Extension declined"
 ],
 "reservation_expiring": [
  "الحجز هينتهي قريب",
  "Booking ends soon"
 ],
 "verification_verified": [
  "محلك اتوثّق",
  "Store verified"
 ],
 "verification_rejected": [
  "طلب توثيق محلك اترفض",
  "Store verification rejected"
 ],
 "verification_suspended": [
  "توثيق محلك اتوقف",
  "Store verification suspended"
 ]
};
export const marketErrorText: Labels = {
 "PRODUCT_PHOTO_REQUIRED": [
  "ضيف صورة واحدة على الأقل عشان المنتج يظهر للمشترين.",
  "Add at least one photo before showing the product to buyers."
 ],
 "PRODUCT_LOCATION": [
  "اختار فرع متحدد مكانه على الخريطة.",
  "Choose a branch that has a map location."
 ],
 "PRODUCT_PHONE": [
  "اكتب رقم موبايل صحيح.",
  "Enter a valid mobile number."
 ],
 "PRODUCT_PRICE": [
  "اكتب سعر صحيح بالجنيه.",
  "Enter a valid price in EGP."
 ],
 "PRODUCT_LIMIT": [
  "وصلت للحد: 200 منتج للمحل.",
  "You reached the limit of 200 products per store."
 ],
 "PRODUCT_UNAVAILABLE": [
  "المنتج ده مش متاح دلوقتي.",
  "This product is not available right now."
 ],
 "BOOST_AMOUNT": [
  "المبلغ لازم يكون من 25 لحد 25,000 جنيه.",
  "The amount must be between 25 and 25,000 EGP."
 ],
 "BOOST_METHOD": [
  "طريقة الدفع دي مش متاحة دلوقتي. اختار طريقة تانية.",
  "That payment method is not available now. Choose another one."
 ],
 "BOOST_REFERENCE": [
  "اكتب رقم العملية أو المرجع اللي ظهرلك بعد التحويل.",
  "Enter the transaction or reference number from your transfer."
 ],
 "BOOST_EXISTS": [
  "الطلب ده عليه ترويج بالفعل.",
  "This request already has a boost."
 ],
 "BOOST_LIMIT": [
  "عندك 3 ترويجات مستنية المراجعة. استنى لحد ما تتراجع.",
  "You have 3 boosts waiting for review. Wait until they are checked."
 ],
 "BOOST_UNAVAILABLE": [
  "الترويج متاح بس للطلبات اللي لسه بتدوّر.",
  "Boosts are only available while the request is searching."
 ],
 "DELIVERY_CODE_REQUIRED": [
  "طلب التوصيل بيتقفل بكود التسليم من تفاصيل الحجز.",
  "Use the delivery code on the booking page to finish the delivery."
 ],
 "DELIVERY_INVALID_FEE": [
  "اكتب رسوم توصيل صحيحة بالجنيه.",
  "Enter the delivery fee in Egyptian pounds."
 ],
 "DELIVERY_UNAVAILABLE": [
  "التوصيل متوقف للمنطقة دي. راجع إعدادات التوصيل.",
  "Delivery is disabled for this area. Check the delivery settings."
 ],
 "DELIVERY_FEE_CHANGED": [
  "رسوم التوصيل اتغيّرت. حدّث الطلب وراجع السعر قبل الإرسال.",
  "The delivery fee changed. Reopen the request and check the fee before sending."
 ],
 "EXPANSION_CHANGED": [
  "اقتراح التوسيع اتغيّر. راجع نطاق البحث الحالي.",
  "The search area changed. Check how far it now goes."
 ],
 "PLAN_REQUIRED": [
  "عشان تعرض منتجات محتاج باقة. ابدأ التجربة المجانية من باقات المحل.",
  "Listing products needs a plan. Start the free trial from Plans and ads."
 ],
 "TRIAL_USED": [
  "المحل استخدم التجربة المجانية قبل كده.",
  "This store has already used its free trial."
 ],
 "PLAN_ACTIVE": [
  "المحل عنده باقة شغالة دلوقتي.",
  "This store already has an active plan."
 ],
 "PAYMENTS_OFF": [
  "الدفع من التطبيق متوقف دلوقتي.",
  "Paying in the app is paused right now."
 ],
 "PAYMENT_METHOD": [
  "طريقة الدفع دي مش متاحة. اختار طريقة تانية.",
  "That payment method is not available. Choose another."
 ],
 "PAYMENT_PROOF": [
  "ارفع صورة التحويل الأول.",
  "Upload the transfer screenshot first."
 ],
 "PAYMENT_REFERENCE": [
  "رقم العملية لازم يكون من 3 لـ 80 حرف.",
  "The transaction number must be 3 to 80 characters."
 ],
 "PAYMENT_PENDING": [
  "فيه دفعة لسه بنراجعها. استنى ردنا الأول.",
  "A payment is still being checked. Wait for it first."
 ],
 "PAYMENT_LIMIT": [
  "عندك 3 دفعات مستنية مراجعة. استنى لحد ما نراجعها.",
  "You have 3 payments waiting for review. Wait until they are checked."
 ],
 "PLAN_UNAVAILABLE": [
  "الباقة دي مش متاحة دلوقتي.",
  "That package is not available right now."
 ],
 "AD_UNAVAILABLE": [
  "الباقة دي مش متاحة دلوقتي.",
  "That package is not available right now."
 ],
 "AD_PRODUCT": [
  "اختار منتج معروض في المحل.",
  "Choose a product that is listed in your store."
 ],
 "OFFER_PLAN_LIMIT": [
  "وصلت للحد الشهري للعروض.",
  "You sent as many offers as your store plan allows this month."
 ],
 "OFFER_CHANGED": [
  "التاجر عدّل العرض. حدّث الأسعار والشروط قبل الاختيار.",
  "The store changed the offer. Refresh to see the latest price and details."
 ],
 "AREA_UNAVAILABLE": [
  "اختار منطقة متاحة.",
  "Choose an available area."
 ],
 "REQUEST_INCOMPLETE": [
  "كمّل بيانات العربية والقطعة والمنطقة.",
  "Complete the vehicle, part and search area."
 ],
 "PROFILE_REQUIRED": [
  "كمّل ملفك الشخصي الأول.",
  "Complete your profile first."
 ],
 "MARKET_FORBIDDEN": [
  "الحساب ده مايقدرش يفتح الطلب أو العرض.",
  "You cannot open this request or offer with this account."
 ],
 "REQUEST_LOCKED": [
  "الحالة اتغيرت. حدّث الصفحة وحاول تاني.",
  "Things have changed. Refresh the page and try again."
 ],
 "OFFER_LOCKED": [
  "الحالة اتغيرت. حدّث الصفحة وحاول تاني.",
  "Things have changed. Refresh the page and try again."
 ],
 "OFFER_INCOMPLETE": [
  "راجع السعر والكمية والمواصفات وطريقة الاستلام.",
  "Check the price, number of parts, details and delivery options."
 ],
 "EXTENSION_LIMIT": [
  "وصلت للحد الأقصى لمدة البحث.",
  "The search has reached its maximum duration."
 ],
 "PHOTO_INVALID": [
  "اختار صورة JPEG أو PNG سليمة أصغر من 20 ميجابايت.",
  "Choose a valid JPEG or PNG under 20 MB."
 ]
};
export const statusLabelText: Labels = {
 "draft": [
  "مسودة",
  "Draft"
 ],
 "searching": [
  "بندوّر على القطعة",
  "Searching"
 ],
 "offers_received": [
  "وصلت عروض",
  "Offers received"
 ],
 "selected": [
  "العرض اتختار",
  "Offer selected"
 ],
 "completed": [
  "الشراء خلص",
  "Purchased"
 ],
 "cancelled": [
  "ملغي",
  "Cancelled"
 ],
 "expired": [
  "وقته خلص",
  "Expired"
 ],
 "active": [
  "متاح",
  "Active"
 ],
 "withdrawn": [
  "عرض مسحوب",
  "Withdrawn"
 ],
 "declined": [
  "عرض مرفوض",
  "Declined"
 ]
};
export const choiceLabelText: Labels = {
 "filters": [
  "فلاتر",
  "Filters"
 ],
 "brakes": [
  "فرامل",
  "Brakes"
 ],
 "electrical": [
  "كهرباء",
  "Electrical"
 ],
 "suspension": [
  "عفشة",
  "Suspension"
 ],
 "other": [
  "قطع أخرى",
  "Other parts"
 ],
 "any": [
  "أي نوع",
  "Any"
 ],
 "new": [
  "جديد",
  "New"
 ],
 "used": [
  "مستعمل",
  "Used"
 ],
 "refurbished": [
  "مجدد",
  "Refurbished"
 ],
 "original": [
  "أصلي",
  "Original"
 ],
 "compatible": [
  "بديل متوافق",
  "Compatible"
 ],
 "pickup": [
  "استلام من المحل",
  "Pickup"
 ],
 "delivery": [
  "توصيل",
  "Delivery"
 ],
 "either": [
  "استلام أو توصيل",
  "Pickup or delivery"
 ]
};

/** What a booking is called. Deliveries also say how far the order got. */
export const bookingLabelText: Labels = {
  pending: ['مستني تأكيد المحل', 'Waiting for the store'],
  reserved: ['المحل أكّد الحجز', 'Booking confirmed'],
  completed: ['الطلب اتسلّم', 'Picked up'],
  rejected: ['المحل رفض الحجز', 'Store declined the booking'],
  cancelled: ['الحجز اتلغى', 'Booking cancelled'],
  expired: ['الحجز انتهى', 'Booking ended'],
  delivery_preparing: ['بنجهّز طلبك', 'Preparing'],
  delivery_dispatched: ['في الطريق', 'Out for delivery'],
  delivery_arrived: ['المندوب وصل', 'Courier has arrived'],
  delivery_completed: ['الطلب اتسلّم', 'Delivered'],
};
