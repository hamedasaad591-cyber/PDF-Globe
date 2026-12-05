/* PDF Globe — client-side PDF tools plus a small API for conversions that need a server. */
(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const API_BASE = String(window.PDF_GLOBE_API_BASE || window.location.origin).replace(/\/+$/, '');
  const apiUrl = (path) => `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  let pdfLib = window.PDFLib;
  const externalLibraryLoads = new Map();

  function loadExternalLibrary(globalName, primaryUrl, fallbackUrl) {
    if (window[globalName]) return Promise.resolve(window[globalName]);
    const pending = externalLibraryLoads.get(globalName);
    if (pending) return pending;

    const load = (url) => new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url;
      script.async = true;
      script.onload = () => {
        if (window[globalName]) resolve(window[globalName]);
        else {
          script.remove();
          reject(new Error('The processing library loaded without exposing ' + globalName + '.'));
        }
      };
      script.onerror = () => {
        script.remove();
        reject(new Error('Unable to download a required processing library.'));
      };
      document.head.appendChild(script);
    });

    const promise = load(primaryUrl).catch(() => load(fallbackUrl)).then((library) => {
      if (!library) throw new Error('A required processing library is unavailable.');
      return library;
    }).catch((error) => {
      externalLibraryLoads.delete(globalName);
      throw error;
    });
    externalLibraryLoads.set(globalName, promise);
    return promise;
  }

  async function ensurePdfLib() {
    pdfLib = await loadExternalLibrary(
      'PDFLib',
      'https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js',
      'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js'
    );
    return pdfLib;
  }

  async function ensurePdfJs() {
    const library = await loadExternalLibrary(
      'pdfjsLib',
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
      'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js'
    );
    library.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
    return library;
  }

  async function ensureJsZip() {
    return loadExternalLibrary(
      'JSZip',
      'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
      'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js'
    );
  }

  async function ensureTesseract() {
    return loadExternalLibrary(
      'Tesseract',
      'https://cdn.jsdelivr.net/npm/tesseract.js@5.0.5/dist/tesseract.min.js',
      'https://unpkg.com/tesseract.js@5.0.5/dist/tesseract.min.js'
    );
  }

  const I18N = {
    ar: {
      nav_tools:'الأدوات',nav_how:'كيف يعمل',nav_privacy:'الخصوصية',get_started:'ابدأ الآن',eyebrow:'أدوات ملفات متاحة للجميع حول العالم',hero_title:'كل ما تحتاجه لملفاتك<br><em>في مكان واحد.</em>',hero_text:'حوّل ملفات PDF وعدّلها وادمجها واضغطها وترجمها بسهولة. أدوات عملية، بواجهة بسيطة، ومصممة لتعمل معك أينما كنت.',explore_tools:'استكشف الأدوات',free_note:'استخدام مجاني ضمن حدود الخدمة',global_note:'مصمم لمستخدمين من مختلف الدول واللغات',convert:'تحويل الملفات',translate:'ترجمة المستندات',merge:'دمج ملفات PDF',stat_tools:'أداة مفيدة',stat_ui:'لغات للواجهة',stat_signup:'لا حاجة إلى حساب',stat_places:'مستخدمون من كل مكان',tools_kicker:'مساحة العمل',tools_title:'اختر الأداة المناسبة لمهمتك',tools_subtitle:'كل الأدوات الأساسية للملفات والمستندات في واجهة واحدة.',search_tools:'ابحث عن أداة...',cat_all:'كل الأدوات',cat_organize:'تنظيم PDF',cat_convert:'التحويل',cat_edit:'التعديل',cat_security:'الحماية',cat_ocr:'استخراج النص والترجمة',saffha_nav:'صفّها',poster_nav:'تقسيم البوسترات',featured_tools_kicker:'أدواتنا المميزة',featured_tools_title:'ابدأ بأكثر الأدوات استخداماً',featured_tools_desc:'أربع أدوات واضحة في مقدمة الموقع لتصل إلى مهمتك مباشرة.',saffha_card_title:'صفّها — التوزيعات والملصقات',saffha_card_desc:'رتّب الصور على A4 أو A3 بمقاسات دقيقة، وأنشئ PDF جاهزاً للطباعة.',poster_card_title:'تقسيم البوسترات الكبيرة',poster_card_desc:'قسّم الملصق الكبير إلى صفحات A4 أو A3 واطبعه بسهولة.',word_card_title:'تحويل PDF إلى Word',word_card_desc:'ارفع ملف PDF وحوّله إلى Word بخطوة واحدة ومعالجة ذكية للصفحات.',featured_card_cta:'افتح الأداة ↗',saffha_feature_title:'صفّها — جهّز التوزيعات والملصقات للطباعة',saffha_feature_desc:'رتّب صورك على ورق A4 أو A3 بمقاسات دقيقة، وصدّر PDF جاهزاً للطباعة.',saffha_feature_cta:'جرّب الأداة ↗',tool_merge:'دمج PDF',desc_merge:'اجمع عدة ملفات في ملف واحد.',tool_split:'تقسيم واستخراج الصفحات',desc_split:'اختر الصفحات التي تريدها.',tool_compress:'ضغط PDF',desc_compress:'قلّل حجم الملف مع محاولة الحفاظ على الجودة.',compress_reduced:'تم تقليل حجم الملف بنجاح.',compress_unchanged:'لم ينتج الضغط ملفاً أصغر؛ لذلك أعدنا الملف الأصلي دون تغيير أو زيادة في الحجم.',compress_size_details:'الحجم قبل: {before} | بعد: {after} | التوفير: {saved}%',tool_rotate:'تدوير الصفحات',desc_rotate:'دوّر صفحات المستند بالاتجاه المناسب.',tool_delete:'حذف الصفحات',desc_delete:'احذف الصفحات غير المطلوبة.',tool_reorder:'ترتيب الصفحات',desc_reorder:'أعد ترتيب الصفحات حسب الأرقام.',tool_pdfword:'PDF إلى Word',desc_pdfword:'حوّل PDF إلى Word. تبقى صفحات النص العادي قابلة للتحرير، وتُحفظ الصفحات المعقدة كصور للمحافظة على تنسيقها.',tool_wordpdf:'Word إلى PDF',desc_wordpdf:'حوّل مستندات Word إلى PDF.',tool_imagepdf:'تحويل الصور إلى PDF',desc_imagepdf:'حوّل JPG وPNG وWebP وAVIF وHEIC وBMP وGIF وTIFF وغيرها إلى ملف PDF واحد.',tool_pdfimage:'PDF إلى صور',desc_pdfimage:'صدّر صفحات PDF بصيغة JPG داخل ZIP.',tool_watermark:'إضافة علامة مائية',desc_watermark:'أضف نصاً شفافاً على صفحات الملف.',tool_numbers:'ترقيم الصفحات',desc_numbers:'أضف أرقاماً إلى صفحات المستند.',tool_sign:'توقيع PDF',desc_sign:'ارسم توقيعك وأضفه إلى صفحة محددة.',tool_protect:'حماية PDF',desc_protect:'أضف كلمة مرور إلى ملفك.',tool_unlock:'فتح PDF',desc_unlock:'أزل كلمة المرور التي تعرفها.',tool_repair:'إصلاح PDF',desc_repair:'أعد حفظ الملف لمحاولة إصلاح بنيته.',tool_ocr:'استخراج النص OCR',desc_ocr:'استخرج النص من الصور والملفات الممسوحة.',tool_translate:'ترجمة المستندات',desc_translate:'ترجم النص إلى لغة أخرى واحفظه في Word.',tool_units:'محول الوحدات والمقادير',desc_units:'حوّل الأوزان والأطوال والحجوم، واحسب مقادير الطبخ والوصفات.',tool_imagecompress:'استوديو تحويل وتحسين الصور',desc_imagecompress:'حوّل JPG وPNG وWebP وAVIF وHEIC وBMP وGIF وTIFF وICO وPDF، وغيّر المقاسات والحدة والجودة.',tool_pdfexcel:'تحويل PDF إلى Excel',desc_pdfexcel:'استخرج الجداول والنصوص المتاحة من PDF إلى ملف Excel قابل للمراجعة.',tool_pdfpptx:'تحويل PDF إلى PowerPoint',desc_pdfpptx:'حوّل كل صفحة من PDF إلى شريحة PowerPoint تحافظ على شكل الصفحة.',directory_kicker:'الأدوات والخدمات',directory_title:'كل أدواتك، مرتبة حسب مهمتك',directory_desc:'اختر القسم الذي تحتاجه، وستجد الأدوات والخدمات التابعة له في مكان واضح.',jump_pdf:'أدوات PDF',jump_pdf_desc:'إدارة وتحويل وتعديل ملفات PDF',jump_print:'التوزيعات والطباعة',jump_print_desc:'بطاقات وملصقات بمقاسات دقيقة',jump_poster:'أدوات البوسترات',jump_poster_desc:'تقسيم التصاميم الكبيرة للطباعة',jump_measure:'تحويل المقاييس',jump_measure_desc:'أوزان وأطوال وحجوم ومقادير',jump_translate:'الترجمة واستخراج النص',jump_translate_desc:'OCR وترجمة المستندات',jump_image:'أدوات الصور',jump_image_desc:'ضغط الصور وتغيير أبعادها',pdf_group_kicker:'الأكثر استخداماً',pdf_group_title:'أدوات PDF',pdf_group_desc:'إدارة ملفات PDF وتنظيم الصفحات والتحويل والتعديل والحماية.',sub_pdf_manage:'إدارة وتنظيم PDF',sub_pdf_manage_desc:'دمج، تقسيم، ضغط وترتيب',sub_pdf_convert:'تحويل الملفات من وإلى PDF',sub_pdf_convert_desc:'Word وExcel وPowerPoint والصور',sub_pdf_edit:'تعديل PDF وحمايته',sub_pdf_edit_desc:'توقيع، علامات مائية، حماية وإصلاح',print_group_kicker:'للطباعة والمدارس والمناسبات',print_group_title:'التوزيعات وأدوات الطباعة',print_group_desc:'جهّز بطاقات الشكر والملصقات والتوزيعات على أوراق A4 وA3 بمقاسات دقيقة.',poster_group_kicker:'تصميم كبير، طباعة سهلة',poster_group_title:'أدوات البوسترات والملصقات الكبيرة',poster_group_desc:'قسّم تصاميمك الكبيرة إلى صفحات متعددة لتجميعها وطباعتها.',measure_group_kicker:'حسابات وتحويلات فورية',measure_group_title:'تحويل المقاييس والوحدات',measure_group_desc:'حوّل الأوزان والمقادير والأطوال والحجوم ودرجات الحرارة بسهولة.',translation_group_kicker:'النصوص واللغات',translation_group_title:'استخراج النص والترجمة',translation_group_desc:'استخرج النص من ملفات PDF المصورة أو ترجم محتوى المستند واحفظ الناتج.',image_group_kicker:'صورك جاهزة للمشاركة',image_group_title:'أدوات الصور',image_group_desc:'حوّل الصور بين الصيغ الشائعة، وغيّر أبعادها، واضغطها، وحسّن حدتها وتباينها قبل الطباعة أو المشاركة.',saffha_card_title:'صفّها — التوزيعات والملصقات',saffha_card_desc:'رتّب الصور والتوزيعات على A4 أو A3 بمقاسات دقيقة، ثم صدّر ملفاً جاهزاً للطباعة.',poster_card_title:'تقسيم البوسترات الكبيرة',poster_card_desc:'قسّم تصميماً كبيراً إلى صفحات A4 أو A3 مع تجهيزها للطباعة والتجميع.',no_results:'لم نعثر على أداة بهذا الاسم. جرّب كلمة بحث أخرى.',workspace_kicker:'منطقة المعالجة',choose_tool:'اختر أداة للبدء',choose_tool_hint:'اضغط على إحدى الأدوات أعلاه، ثم أضف الملف واتبع التعليمات.',drop_title:'اسحب ملفاتك إلى هنا',drop_subtitle:'أو اختر الملفات من جهازك',browse_files:'اختيار الملفات',accepted_files:'PDF أو صور أو Word حسب الأداة · حتى 50 MB للملف',run_tool:'تنفيذ الأداة',secure_hint:'لا نحتفظ بنسخ دائمة من الملفات على هذا الموقع.',processing:'جارٍ المعالجة...',how_kicker:'سهل من البداية للنهاية',how_title:'ثلاث خطوات، ومهمتك تنتهي',step1_title:'اختر الأداة',step1_text:'حدد ما تريد فعله بملفك من قائمة الأدوات.',step2_title:'أضف الملف',step2_text:'ارفع ملفك واضبط الخيارات المناسبة.',step3_title:'حمّل النتيجة',step3_text:'نزّل الملف بعد انتهاء المعالجة.',privacy_title:'ملفاتك تستحق الخصوصية',privacy_text:'تتم معظم عمليات PDF داخل متصفحك على جهازك. بعض التحويلات والترجمة تحتاج إرسال الملف أو النص إلى الخادم أو مزود الترجمة لتنفيذها. لا ترفع معلومات حساسة إلا إذا كنت موافقاً على طريقة المعالجة.',privacy_point1:'لا نطلب إنشاء حساب',privacy_point2:'حذف الملفات المؤقتة بعد المعالجة',footer_note:'أدوات الملفات للجميع، أينما كانوا.',footer_about:'من نحن',footer_contact:'تواصل معنا',footer_privacy:'الخصوصية',footer_terms:'الشروط',disclaimer:'هذه المنصة أداة مساعدة. راجع نتائج التحويل والترجمة قبل الاعتماد الرسمي، فقد تختلف الجودة بحسب الملف واللغة.',
      opt_pages:'أرقام الصفحات',opt_pages_hint:'اكتب الأرقام أو النطاقات مثل 1-3,5,8-10. يبدأ الترقيم من 1.',opt_degrees:'زاوية التدوير',opt_all_pages:'كل الصفحات',opt_selected_pages:'صفحات محددة',opt_watermark:'نص العلامة المائية',opt_password:'كلمة المرور',opt_password_hint:'استخدم كلمة مرور قوية واحتفظ بها في مكان آمن.',opt_order:'الترتيب الجديد للصفحات',opt_order_hint:'اكتب أرقام الصفحات بالترتيب المطلوب، مثال: 3,1,2,4.',opt_source:'لغة الملف الأصلية',opt_target:'اللغة المطلوب الترجمة إليها',opt_auto:'تلقائي (مع LibreTranslate فقط)',opt_ocr_lang:'لغات التعرف على النص',opt_ocr_hint:'رموز Tesseract مثل eng+ara+fra. قد يتم تنزيل بيانات اللغة عند أول استخدام.',opt_page:'رقم الصفحة',opt_signature:'ارسم توقيعك داخل المربع',opt_clear:'مسح التوقيع',opt_translation_consent:'أوافق على إرسال النص المستخرج إلى مزود الترجمة الخارجي لمعالجته.',opt_note:'ملاحظة',opt_quality:'جودة الصور',opt_word_mode:'طريقة التحويل إلى Word',opt_word_structured:'جداول وتخطيط قابلان للتحرير (يحاول مطابقة التنسيق)',opt_word_layout:'مطابقة شكل PDF الأصلي (كل صفحة صورة، والنص غير قابل للتحرير)',opt_word_editable:'استخراج نص قابل للتحرير عبر pdf2docx (قد يتغير ترتيب العربية والجداول)',opt_word_hybrid:'تحويل هجين يحفظ الصفحات المعقدة كصور (النص في الصفحات العادية قابل للتحرير)',opt_word_mode_hint:'الخيار الموصى به: يعيد بناء الصفحات ذات الجداول والمخططات كجدول Word بخلايا ونصوص قابلة للتعديل، مع محاولة الحفاظ على مواقع الأعمدة والصفوف والحدود والخطوط. قد يختلف التنسيق قليلاً لأن PDF لا يخزن دائماً بنية الجدول الأصلية. الصفحات الممسوحة ضوئياً أو التي تعتمد على صورة كبيرة بلا نص قابل للاستخراج تبقى صوراً.',word_structured_notice:'تم إنشاء Word بجداول وخلايا نصية قابلة للتحرير قدر الإمكان. راجع مواقع الخلايا والخطوط؛ قد تحتاج إلى ضبط يدوي. الصفحات الممسوحة أو المعتمدة على صور كبيرة قد تبقى صوراً.',word_layout_notice:'تم الحفاظ على شكل الصفحات. محتوى الصفحات مدرج كصور داخل Word ولا يمكن تحرير الكلمات مباشرة.',word_editable_notice:'هذا وضع استخراج نص تجريبي؛ راجع اتجاه العربية وترتيب النص والتنسيق قبل الاعتماد عليه.',word_hybrid_notice:'تم إنشاء ملف Word هجين: النص في الصفحات العادية قابل للتحرير، بينما قد تُدرج الصفحات التي تحتوي على جداول أو مخططات معقدة كصور للحفاظ على شكلها وترتيب عناصرها.',
      error_select:'اختر ملفاً أولاً.',error_pdf:'هذا الملف ليس PDF صالحاً أو تعذر فتحه.',error_pdf_one:'اختر ملف PDF واحداً.',error_two:'اختر ملفين على الأقل.',error_pages:'تحقق من أرقام الصفحات التي أدخلتها.',error_password:'أدخل كلمة المرور.',error_consent:'يجب الموافقة على إرسال النص إلى خدمة الترجمة قبل المتابعة.',error_signature:'ارسم توقيعك أولاً.',error_server:'تعذر تنفيذ العملية على الخادم.',done:'اكتملت العملية بنجاح.',download:'تنزيل الملف',remove:'إزالة',working:'جارٍ تجهيز الملف...',ocr_started:'جارٍ قراءة صفحات الملف...',translation_started:'جارٍ استخراج النص وترجمته...',translation_warning:'الترجمة الآلية قد تخطئ في الأسماء والمصطلحات والتنسيق. راجع النص قبل استخدامه.',pages_count:'عدد الصفحات',file_count:'ملف/ملفات',
    },
    en: {
      nav_tools:'Tools',nav_how:'How it works',nav_privacy:'Privacy',get_started:'Get started',eyebrow:'File tools for everyone, everywhere',hero_title:'Everything your files need<br><em>in one place.</em>',hero_text:'Convert, edit, merge, compress and translate PDF files with practical tools and a simple interface built to work wherever you are.',explore_tools:'Explore tools',free_note:'Free use within service limits',global_note:'Made for people across countries and languages',convert:'File conversion',translate:'Document translation',merge:'Merge PDF files',stat_tools:'Useful tools',stat_ui:'Interface languages',stat_signup:'No account required',stat_places:'Users everywhere',tools_kicker:'Workspace',tools_title:'Choose the right tool for your task',tools_subtitle:'Essential PDF and document tools in one workspace.',search_tools:'Search for a tool...',cat_all:'All tools',cat_organize:'Organize PDF',cat_convert:'Convert',cat_edit:'Edit',cat_security:'Security',cat_ocr:'OCR & translation',saffha_nav:'Saffha',poster_nav:'Poster splitter',featured_tools_kicker:'Featured tools',featured_tools_title:'Start with the tools people need most',featured_tools_desc:'Four clear shortcuts at the top of the homepage.',saffha_card_title:'Saffha — labels and handouts',saffha_card_desc:'Arrange images on A4 or A3 at exact sizes and export a print-ready PDF.',poster_card_title:'Large poster splitter',poster_card_desc:'Split a large poster across A4 or A3 sheets for easy printing.',word_card_title:'Convert PDF to Word',word_card_desc:'Upload a PDF and convert it to Word in one step with smart page handling.',featured_card_cta:'Open tool ↗',saffha_feature_title:'Saffha — Arrange labels and handouts for print',saffha_feature_desc:'Arrange images on A4 or A3 at exact sizes and export a print-ready PDF.',saffha_feature_cta:'Open tool ↗',tool_merge:'Merge PDF',desc_merge:'Combine multiple files into one.',tool_split:'Split / extract pages',desc_split:'Choose the pages you need.',tool_compress:'Compress PDF',desc_compress:'Reduce file size while trying to preserve quality.',compress_reduced:'PDF size reduced successfully.',compress_unchanged:'No smaller PDF could be produced, so the original file is returned unchanged.',compress_size_details:'Before: {before} | After: {after} | Saved: {saved}%',tool_rotate:'Rotate pages',desc_rotate:'Rotate document pages to the right direction.',tool_delete:'Delete pages',desc_delete:'Remove pages you do not need.',tool_reorder:'Reorder pages',desc_reorder:'Rearrange pages using page numbers.',tool_pdfword:'PDF to Word',desc_pdfword:'Convert PDF pages to Word. Ordinary text pages remain editable, while complex pages are preserved as images to protect their layout.',tool_wordpdf:'Word to PDF',desc_wordpdf:'Convert Word documents into PDF.',tool_imagepdf:'Images to PDF',desc_imagepdf:'Turn JPG and PNG images into a PDF.',tool_pdfimage:'PDF to images',desc_pdfimage:'Export PDF pages as JPG images in a ZIP.',tool_watermark:'Add watermark',desc_watermark:'Place translucent text on every page.',tool_numbers:'Add page numbers',desc_numbers:'Insert page numbers into your document.',tool_sign:'Sign PDF',desc_sign:'Draw a signature and add it to a page.',tool_protect:'Protect PDF',desc_protect:'Add a password to your PDF.',tool_unlock:'Unlock PDF',desc_unlock:'Remove a password you already know.',tool_repair:'Repair PDF',desc_repair:'Rewrite the file to attempt structural repair.',tool_ocr:'Extract text (OCR)',desc_ocr:'Recognize text in images and scanned files.',tool_translate:'Translate documents',desc_translate:'Translate extracted text and save it as Word.',tool_units:'Unit & measurement converter',desc_units:'Convert weight, length, volume, temperature and scale cooking recipes.',tool_imagecompress:'Compress & resize images',desc_imagecompress:'Compress JPG, PNG and WebP images and resize dimensions.',tool_pdfexcel:'PDF to Excel',desc_pdfexcel:'Extract detected PDF tables into an editable Excel workbook.',tool_pdfpptx:'PDF to PowerPoint',desc_pdfpptx:'Turn each PDF page into a PowerPoint slide image to preserve its appearance.',directory_kicker:'Tools and services',directory_title:'Everything you need, organized by task',directory_desc:'Choose a category to find the right tool without searching through a long list.',jump_pdf:'PDF tools',jump_pdf_desc:'Manage, convert and edit PDF files',jump_print:'Handouts and print tools',jump_print_desc:'Labels and print layouts at exact sizes',jump_poster:'Poster tools',jump_poster_desc:'Split large designs for printing',jump_measure:'Unit converter',jump_measure_desc:'Weight, length, volume and measures',jump_translate:'OCR and translation',jump_translate_desc:'Extract text and translate documents',jump_image:'Image tools',jump_image_desc:'Compress and resize pictures',pdf_group_kicker:'Most used',pdf_group_title:'PDF tools',pdf_group_desc:'Manage PDFs, organize pages, convert formats, edit and protect documents.',sub_pdf_manage:'Organize PDF files',sub_pdf_manage_desc:'Merge, split, compress and reorder',sub_pdf_convert:'Convert files to and from PDF',sub_pdf_convert_desc:'Word, Excel, PowerPoint and images',sub_pdf_edit:'Edit and protect PDF',sub_pdf_edit_desc:'Sign, watermark, secure and repair',print_group_kicker:'For print, school and celebrations',print_group_title:'Handouts and print tools',print_group_desc:'Prepare labels, thank-you cards and handouts on A4 or A3 at precise sizes.',poster_group_kicker:'Large design, simple printing',poster_group_title:'Poster and large-format tools',poster_group_desc:'Split large designs into multiple sheets ready to print and assemble.',measure_group_kicker:'Instant calculations and conversions',measure_group_title:'Unit and measurement converter',measure_group_desc:'Convert weight, measures, length, volume and temperature in seconds.',translation_group_kicker:'Text and languages',translation_group_title:'Text extraction and translation',translation_group_desc:'Extract text from scanned PDFs or translate document content and save the result.',image_group_kicker:'Images ready to share',image_group_title:'Image tools',image_group_desc:'Compress images and adjust dimensions and quality before uploading or printing.',saffha_card_title:'Saffha — handouts and labels',saffha_card_desc:'Arrange labels and images on A4 or A3 at exact sizes, then export a print-ready file.',poster_card_title:'Large poster splitter',poster_card_desc:'Split a large design into A4 or A3 pages ready to print and assemble.',no_results:'No matching tool found. Try another search term.',workspace_kicker:'Processing area',choose_tool:'Choose a tool to begin',choose_tool_hint:'Select one of the tools above, add your file and follow the instructions.',drop_title:'Drop your files here',drop_subtitle:'or choose files from your device',browse_files:'Choose files',accepted_files:'PDF, images or Word depending on the tool · up to 50 MB per file',run_tool:'Run tool',secure_hint:'We do not keep permanent copies of your files on this site.',processing:'Processing...',how_kicker:'Easy from start to finish',how_title:'Three steps and you are done',step1_title:'Choose a tool',step1_text:'Select what you want to do from the tools list.',step2_title:'Add your file',step2_text:'Upload your file and adjust the options.',step3_title:'Download result',step3_text:'Download your file when processing is complete.',privacy_title:'Your files deserve privacy',privacy_text:'Most PDF operations run in your browser on your device. Some conversions and translation require sending the file or text to the server or translation provider. Do not upload sensitive information unless you agree with the processing method.',privacy_point1:'No account required',privacy_point2:'Temporary files are deleted after processing',footer_note:'File tools for everyone, wherever they are.',footer_about:'About',footer_contact:'Contact',footer_privacy:'Privacy',footer_terms:'Terms',disclaimer:'This platform is an assistant tool. Review converted and translated results before official use; quality can vary by file and language.',
      opt_pages:'Page numbers',opt_pages_hint:'Enter page numbers or ranges, e.g. 1-3,5,8-10. Numbering starts at 1.',opt_degrees:'Rotation angle',opt_all_pages:'All pages',opt_selected_pages:'Selected pages',opt_watermark:'Watermark text',opt_password:'Password',opt_password_hint:'Use a strong password and keep it somewhere safe.',opt_order:'New page order',opt_order_hint:'Enter page numbers in the desired order, e.g. 3,1,2,4.',opt_source:'Document language',opt_target:'Translate into',opt_auto:'Auto (LibreTranslate only)',opt_ocr_lang:'OCR languages',opt_ocr_hint:'Tesseract codes such as eng+ara+fra. Language data may download on first use.',opt_page:'Page number',opt_signature:'Draw your signature in the box',opt_clear:'Clear signature',opt_translation_consent:'I agree to send the extracted text to the external translation provider for processing.',opt_note:'Note',opt_quality:'Image quality',opt_word_mode:'Word conversion mode',opt_word_structured:'Editable tables and layout (best-effort formatting match)',opt_word_layout:'Match the original PDF appearance (each page is an image; text is not editable)',opt_word_editable:'Extract editable text with pdf2docx (Arabic order and tables may shift)',opt_word_hybrid:'Hybrid: preserve complex pages as images (ordinary text remains editable)',opt_word_mode_hint:'Recommended: pages containing tables or diagrams are reconstructed as native Word tables with editable cells and text. Row/column positions, borders and typography are approximated. Formatting can still differ because PDFs do not always store semantic table structure. Scanned pages or large image-only pages without selectable text remain images.',word_structured_notice:'Word was created with editable table cells as closely as possible. Review cell positions, borders and lines; some pages may need manual adjustment. Scanned or large image-only pages may remain images.',word_layout_notice:'Page appearance was preserved. Page content is embedded as images in Word, so individual words cannot be edited.',word_editable_notice:'This is experimental text extraction. Review Arabic direction, text order and layout before relying on it.',word_hybrid_notice:'A hybrid Word file was created: ordinary text pages are editable; pages detected as complex tables or diagrams may be embedded as images to preserve their layout.',
      error_select:'Choose a file first.',error_pdf:'This is not a valid PDF or it could not be opened.',error_pdf_one:'Choose one PDF file.',error_two:'Choose at least two files.',error_pages:'Check the page numbers you entered.',error_password:'Enter a password.',error_consent:'Consent is required before sending text to the translation service.',error_signature:'Draw your signature first.',error_server:'The server could not complete the operation.',done:'Your file is ready.',download:'Download file',remove:'Remove',working:'Preparing your file...',ocr_started:'Reading document pages...',translation_started:'Extracting and translating text...',translation_warning:'Machine translation can make mistakes in names, terminology and formatting. Review the result before using it.',pages_count:'Pages',file_count:'file(s)',
    },
    fr: {nav_tools:'Outils',nav_how:'Comment ça marche',nav_privacy:'Confidentialité',get_started:'Commencer',eyebrow:'Des outils de fichiers pour tous, partout',hero_title:'Tout pour vos fichiers<br><em>au même endroit.</em>',hero_text:'Convertissez, modifiez, fusionnez, compressez et traduisez vos PDF avec des outils pratiques.',explore_tools:'Voir les outils',free_note:'Utilisation gratuite selon les limites du service',global_note:'Pour tous les pays et toutes les langues',tools_kicker:'Espace de travail',tools_title:'Choisissez l’outil adapté',tools_subtitle:'Les outils essentiels pour PDF et documents.',search_tools:'Rechercher un outil...',cat_all:'Tous les outils',cat_organize:'Organiser PDF',cat_convert:'Convertir',cat_edit:'Modifier',cat_security:'Sécurité',cat_ocr:'OCR et traduction',saffha_nav:'Saffha',poster_nav:'Découper une affiche',featured_tools_kicker:'Outils à découvrir',featured_tools_title:'Commencez par les outils essentiels',featured_tools_desc:'Trois accès directs aux outils les plus utiles.',saffha_card_title:'Saffha — étiquettes et supports',saffha_card_desc:'Placez vos images sur A4 ou A3 aux dimensions exactes et exportez un PDF prêt à imprimer.',poster_card_title:'Découper une grande affiche',poster_card_desc:'Répartissez une grande affiche sur plusieurs feuilles A4 ou A3.',word_card_title:'Convertir PDF en Word',word_card_desc:'Importez un PDF et convertissez-le en Word en une étape avec traitement intelligent des pages.',featured_card_cta:'Ouvrir l’outil ↗',saffha_feature_title:'Saffha — Préparez vos étiquettes et supports à imprimer',saffha_feature_desc:'Disposez vos images sur A4 ou A3 avec des dimensions exactes, puis exportez un PDF prêt à imprimer.',saffha_feature_cta:'Ouvrir l’outil ↗',workspace_kicker:'Zone de traitement',choose_tool:'Choisissez un outil',choose_tool_hint:'Sélectionnez un outil, ajoutez votre fichier et suivez les instructions.',drop_title:'Déposez vos fichiers ici',drop_subtitle:'ou choisissez des fichiers',browse_files:'Choisir des fichiers',run_tool:'Lancer',how_kicker:'Simple du début à la fin',how_title:'Trois étapes simples',step1_title:'Choisir un outil',step2_title:'Ajouter le fichier',step3_title:'Télécharger le résultat',privacy_title:'Vos fichiers méritent la confidentialité',footer_note:'Des outils pour tous, partout.',footer_about:'À propos',footer_contact:'Contact',footer_privacy:'Confidentialité',footer_terms:'Conditions',download:'Télécharger',done:'Opération terminée.',
    },
    es: {nav_tools:'Herramientas',nav_how:'Cómo funciona',nav_privacy:'Privacidad',get_started:'Empezar',eyebrow:'Herramientas de archivos para todos, en cualquier lugar',hero_title:'Todo lo que tus archivos necesitan<br><em>en un solo lugar.</em>',hero_text:'Convierte, edita, combina, comprime y traduce archivos PDF con herramientas prácticas.',explore_tools:'Ver herramientas',free_note:'Uso gratuito dentro de los límites del servicio',global_note:'Diseñado para personas de todos los países e idiomas',tools_kicker:'Espacio de trabajo',tools_title:'Elige la herramienta adecuada',tools_subtitle:'Herramientas esenciales para PDF y documentos.',search_tools:'Buscar herramienta...',cat_all:'Todas',cat_organize:'Organizar PDF',cat_convert:'Convertir',cat_edit:'Editar',cat_security:'Seguridad',cat_ocr:'OCR y traducción',saffha_nav:'Saffha',poster_nav:'Dividir pósteres',featured_tools_kicker:'Herramientas destacadas',featured_tools_title:'Empieza con las herramientas principales',featured_tools_desc:'Accesos directos a tres herramientas útiles.',saffha_card_title:'Saffha — etiquetas y tarjetas',saffha_card_desc:'Coloca imágenes en A4 o A3 con medidas exactas y exporta un PDF listo para imprimir.',poster_card_title:'Dividir pósteres grandes',poster_card_desc:'Divide un póster grande en varias hojas A4 o A3 para imprimirlo fácilmente.',word_card_title:'Convertir PDF a Word',word_card_desc:'Sube un PDF y conviértelo a Word en un paso con procesamiento inteligente.',featured_card_cta:'Abrir herramienta ↗',saffha_feature_title:'Saffha — Prepara etiquetas y materiales para imprimir',saffha_feature_desc:'Organiza imágenes en A4 o A3 con medidas exactas y exporta un PDF listo para imprimir.',saffha_feature_cta:'Abrir herramienta ↗',workspace_kicker:'Área de procesamiento',choose_tool:'Elige una herramienta',choose_tool_hint:'Selecciona una herramienta, añade tu archivo y sigue las instrucciones.',drop_title:'Arrastra tus archivos aquí',drop_subtitle:'o selecciona archivos',browse_files:'Elegir archivos',run_tool:'Ejecutar',how_kicker:'Fácil de principio a fin',how_title:'Tres pasos sencillos',step1_title:'Elige una herramienta',step2_title:'Añade tu archivo',step3_title:'Descarga el resultado',privacy_title:'Tus archivos merecen privacidad',footer_note:'Herramientas para todos, en todas partes.',footer_about:'Acerca de',footer_contact:'Contacto',footer_privacy:'Privacidad',footer_terms:'Términos',download:'Descargar',done:'Proceso completado.',
    },
    tr: {nav_tools:'Araçlar',nav_how:'Nasıl çalışır',nav_privacy:'Gizlilik',get_started:'Başla',eyebrow:'Herkes için, her yerde dosya araçları',hero_title:'Dosyalarınız için gereken her şey<br><em>tek yerde.</em>',hero_text:'PDF dosyalarını kolayca dönüştürün, düzenleyin, birleştirin, sıkıştırın ve çevirin.',explore_tools:'Araçları keşfet',free_note:'Hizmet sınırları içinde ücretsiz kullanım',global_note:'Farklı ülkeler ve diller için tasarlandı',tools_kicker:'Çalışma alanı',tools_title:'İşiniz için doğru aracı seçin',tools_subtitle:'PDF ve belgeler için temel araçlar.',search_tools:'Araç ara...',cat_all:'Tüm araçlar',cat_organize:'PDF düzenle',cat_convert:'Dönüştür',cat_edit:'Düzenle',cat_security:'Güvenlik',cat_ocr:'OCR ve çeviri',saffha_nav:'Saffha',poster_nav:'Poster bölücü',featured_tools_kicker:'Öne çıkan araçlar',featured_tools_title:'Önce en çok ihtiyaç duyulan araçları deneyin',featured_tools_desc:'Ana sayfanın üstünde üç hızlı araç bağlantısı.',saffha_card_title:'Saffha — etiket ve kart düzenleme',saffha_card_desc:'Görselleri A4 veya A3 üzerine doğru ölçülerle yerleştirip baskıya hazır PDF indirin.',poster_card_title:'Büyük posterleri böl',poster_card_desc:'Büyük bir posteri kolay yazdırma için A4 veya A3 sayfalarına bölün.',word_card_title:'PDF\'den Word\'e dönüştür',word_card_desc:'PDF yükleyin ve akıllı sayfa işleme ile tek adımda Word\'e dönüştürün.',featured_card_cta:'Aracı aç ↗',saffha_feature_title:'Saffha — Etiketleri ve baskı tasarımlarını düzenleyin',saffha_feature_desc:'Görselleri A4 veya A3 üzerine tam ölçülerle yerleştirin ve baskıya hazır PDF indirin.',saffha_feature_cta:'Aracı aç ↗',workspace_kicker:'İşlem alanı',choose_tool:'Başlamak için araç seçin',choose_tool_hint:'Bir araç seçin, dosyanızı ekleyin ve talimatları izleyin.',drop_title:'Dosyalarınızı buraya bırakın',drop_subtitle:'veya cihazınızdan seçin',browse_files:'Dosya seç',run_tool:'Çalıştır',how_kicker:'Başından sonuna kolay',how_title:'Üç adımda tamamlayın',step1_title:'Araç seçin',step2_title:'Dosyanızı ekleyin',step3_title:'Sonucu indirin',privacy_title:'Dosyalarınız gizliliği hak ediyor',footer_note:'Herkes için dosya araçları.',footer_about:'Hakkımızda',footer_contact:'İletişim',footer_privacy:'Gizlilik',footer_terms:'Koşullar',download:'Dosyayı indir',done:'İşlem tamamlandı.',
    },
    ur: {nav_tools:'ٹولز',nav_how:'طریقہ کار',nav_privacy:'رازداری',get_started:'شروع کریں',eyebrow:'ہر جگہ ہر شخص کے لیے فائل ٹولز',hero_title:'آپ کی فائلوں کی ہر ضرورت<br><em>ایک جگہ۔</em>',hero_text:'PDF فائلوں کو تبدیل، ترمیم، ضم، کمپریس اور ترجمہ کریں۔',explore_tools:'ٹولز دیکھیں',free_note:'سروس کی حدود میں مفت استعمال',global_note:'تمام ممالک اور زبانوں کے صارفین کے لیے',tools_kicker:'ورک اسپیس',tools_title:'اپنے کام کے لیے ٹول منتخب کریں',tools_subtitle:'PDF اور دستاویزات کے ضروری ٹولز۔',search_tools:'ٹول تلاش کریں...',cat_all:'تمام ٹولز',cat_organize:'PDF ترتیب',cat_convert:'تبدیل کریں',cat_edit:'ترمیم',cat_security:'حفاظت',cat_ocr:'OCR اور ترجمہ',saffha_nav:'صفّها',poster_nav:'پوسٹر تقسیم کریں',featured_tools_kicker:'نمایاں ٹولز',featured_tools_title:'اہم ٹولز سے آغاز کریں',featured_tools_desc:'ہوم پیج کے اوپر تین آسان شارٹ کٹس۔',saffha_card_title:'صفّها — لیبلز اور ہینڈ آؤٹس',saffha_card_desc:'تصاویر کو A4 یا A3 پر درست سائز میں ترتیب دیں اور پرنٹ کے لیے PDF بنائیں۔',poster_card_title:'بڑے پوسٹر کو تقسیم کریں',poster_card_desc:'بڑے پوسٹر کو آسان پرنٹنگ کے لیے A4 یا A3 صفحات میں تقسیم کریں۔',word_card_title:'PDF کو Word میں تبدیل کریں',word_card_desc:'PDF اپ لوڈ کریں اور اسمارٹ صفحہ پراسیسنگ کے ساتھ ایک مرحلے میں Word بنائیں۔',featured_card_cta:'ٹول کھولیں ↗',saffha_feature_title:'صفّها — لیبلز اور ہینڈ آؤٹس پرنٹ کے لیے تیار کریں',saffha_feature_desc:'تصاویر کو درست سائز کے ساتھ A4 یا A3 پر ترتیب دیں اور پرنٹ کے لیے تیار PDF حاصل کریں۔',saffha_feature_cta:'ٹول کھولیں ↗',workspace_kicker:'فائل پراسیسنگ',choose_tool:'شروع کرنے کے لیے ٹول منتخب کریں',choose_tool_hint:'اوپر سے ٹول منتخب کریں، فائل شامل کریں اور ہدایات پر عمل کریں۔',drop_title:'فائلیں یہاں چھوڑیں',drop_subtitle:'یا اپنے آلے سے منتخب کریں',browse_files:'فائل منتخب کریں',run_tool:'چلائیں',how_kicker:'شروع سے آخر تک آسان',how_title:'تین آسان مراحل',step1_title:'ٹول منتخب کریں',step2_title:'فائل شامل کریں',step3_title:'نتیجہ ڈاؤن لوڈ کریں',privacy_title:'آپ کی فائلوں کی رازداری اہم ہے',footer_note:'ہر جگہ ہر شخص کے لیے فائل ٹولز۔',footer_about:'ہمارے بارے میں',footer_contact:'رابطہ',footer_privacy:'رازداری',footer_terms:'شرائط',download:'فائل ڈاؤن لوڈ کریں',done:'کام مکمل ہوگیا۔'
    }
  };
    Object.assign(I18N.ar, {
    tool_excelpdf:'تحويل Excel إلى PDF',
    desc_excelpdf:'حوّل ملفات XLSX وXLS وODS وCSV إلى ملف PDF جاهز للطباعة.',
    tool_powerpointpdf:'تحويل PowerPoint إلى PDF',
    desc_powerpointpdf:'حوّل عروض PPTX وPPT وPPSX وODP إلى PDF مع الحفاظ على الشرائح.',
    tool_dicompdf:'تحويل DICOM إلى PDF',
    desc_dicompdf:'حوّل ملفات DCM وDICOM الطبية متعددة الصفحات أو الإطارات إلى PDF.',
    tool_dwgpfd:'تحويل AutoCAD DWG إلى PDF',
    desc_dwgpfd:'حوّل رسومات DWG ثنائية الأبعاد وتخطيطات الطباعة إلى PDF.',
    jump_special:'صيغ طبية وهندسية',
    jump_special_desc:'تحويل DICOM وDWG إلى PDF',
    special_group_kicker:'ملفات متخصصة',
    special_group_title:'تحويل الملفات الطبية والهندسية',
    special_group_desc:'أدوات مخصصة لتحويل صور DICOM الطبية ورسومات AutoCAD إلى مستند PDF.',
    opt_dicom_consent:'أوافق على رفع ملفات DICOM إلى الخادم مؤقتاً لمعالجة الصور وتحويلها إلى PDF.',
    dicom_consent_required:'يجب تأكيد موافقتك قبل معالجة ملفات DICOM.',
    dicom_output_note:'تم تضمين بيانات الصور في PDF فقط. قد تظهر بيانات أو أسماء مطبوعة داخل صورة الفحص نفسها.',
    dicom_privacy_warning:'تنبيه خصوصية: قد تحتوي ملفات DICOM على أسماء وبيانات صحية حساسة. لا ترفعها إلا إذا كان لديك إذن باستخدامها.',
    dwg_limit_note:'محرك DWG يدعم الرسومات ثنائية الأبعاد الشائعة؛ بعض عناصر AutoCAD المتقدمة أو ثلاثية الأبعاد قد لا تظهر.',
    excel_pdf_note:'التحويل يستخدم إعدادات الطباعة في ورقة العمل؛ راجع اتجاه الصفحة والهوامش قبل التحويل.',
    powerpoint_pdf_note:'كل شريحة تتحول إلى صفحة PDF. راجع الخطوط والوسائط المضمنة بعد التحويل.'
  });
  Object.assign(I18N.en, {
    tool_excelpdf:'Excel to PDF',
    desc_excelpdf:'Convert XLSX, XLS, ODS and CSV spreadsheets into print-ready PDF.',
    tool_powerpointpdf:'PowerPoint to PDF',
    desc_powerpointpdf:'Convert PPTX, PPT, PPSX and ODP presentations into PDF slides.',
    tool_dicompdf:'DICOM to PDF',
    desc_dicompdf:'Convert multi-file and multi-frame DCM/DICOM medical images into PDF pages.',
    tool_dwgpfd:'AutoCAD DWG to PDF',
    desc_dwgpfd:'Convert supported 2D DWG drawings and paper layouts into PDF.',
    jump_special:'Medical & CAD files',
    jump_special_desc:'Convert DICOM and DWG to PDF',
    special_group_kicker:'Specialized file types',
    special_group_title:'Medical & CAD file conversion',
    special_group_desc:'Dedicated tools for converting DICOM medical images and AutoCAD drawings into PDF.',
    opt_dicom_consent:'I agree to upload DICOM files temporarily to the server so their image data can be converted to PDF.',
    dicom_consent_required:'You must confirm consent before processing DICOM files.',
    dicom_output_note:'The PDF contains rendered image pixels only. Names or other labels burned into the scan image may still be visible.',
    dicom_privacy_warning:'Privacy warning: DICOM files may contain names and sensitive medical information. Upload them only when you have permission.',
    dwg_limit_note:'The DWG engine targets common 2D drawings. Some advanced or 3D AutoCAD entities may not render.',
    excel_pdf_note:'Conversion uses the worksheet print settings. Review page orientation and margins before conversion.',
    powerpoint_pdf_note:'Each slide becomes a PDF page. Review fonts and embedded media after conversion.'
  });

  const toolMeta = {
    merge:{title:'tool_merge',desc:'desc_merge',accept:'.pdf',multiple:true},split:{title:'tool_split',desc:'desc_split',accept:'.pdf'},compress:{title:'tool_compress',desc:'desc_compress',accept:'.pdf'},rotate:{title:'tool_rotate',desc:'desc_rotate',accept:'.pdf'},delete:{title:'tool_delete',desc:'desc_delete',accept:'.pdf'},reorder:{title:'tool_reorder',desc:'desc_reorder',accept:'.pdf'},'pdf-word':{title:'tool_pdfword',desc:'desc_pdfword',accept:'.pdf'},'word-pdf':{title:'tool_wordpdf',desc:'desc_wordpdf',accept:'.doc,.docx,.odt,.rtf'},'image-pdf':{title:'tool_imagepdf',desc:'desc_imagepdf',accept:'.jpg,.jpeg,.jfif,.png,.webp,.avif,.heic,.heif,.bmp,.gif,.tif,.tiff,.ico,.tga,.ppm,.pgm,.pbm,.pcx',multiple:true,maxFiles:20,maxMB:25,maxTotalMB:120},'pdf-image':{title:'tool_pdfimage',desc:'desc_pdfimage',accept:'.pdf'},watermark:{title:'tool_watermark',desc:'desc_watermark',accept:'.pdf'},numbers:{title:'tool_numbers',desc:'desc_numbers',accept:'.pdf'},sign:{title:'tool_sign',desc:'desc_sign',accept:'.pdf'},protect:{title:'tool_protect',desc:'desc_protect',accept:'.pdf'},unlock:{title:'tool_unlock',desc:'desc_unlock',accept:'.pdf'},repair:{title:'tool_repair',desc:'desc_repair',accept:'.pdf'},ocr:{title:'tool_ocr',desc:'desc_ocr',accept:'.pdf,.png,.jpg,.jpeg,.webp'},translate:{title:'tool_translate',desc:'desc_translate',accept:'.pdf'},
    'excel-pdf':{title:'tool_excelpdf',desc:'desc_excelpdf',accept:'.xlsx,.xls,.xlsm,.ods,.csv',maxMB:25},
    'powerpoint-pdf':{title:'tool_powerpointpdf',desc:'desc_powerpointpdf',accept:'.pptx,.ppt,.ppsx,.odp',maxMB:25},
    'dicom-pdf':{title:'tool_dicompdf',desc:'desc_dicompdf',accept:'.dcm,.dicom,.ima',multiple:true,maxFiles:60,maxTotalMB:120},
    'dwg-pdf':{title:'tool_dwgpfd',desc:'desc_dwgpfd',accept:'.dwg',maxMB:25}
  };
  const LANGS = [['ar','العربية / Arabic'],['en','English'],['fr','Français'],['es','Español'],['de','Deutsch'],['it','Italiano'],['pt','Português'],['tr','Türkçe'],['ur','اردو'],['hi','हिन्दी'],['zh','中文'],['ja','日本語'],['ko','한국어'],['ru','Русский'],['nl','Nederlands'],['pl','Polski'],['sv','Svenska'],['fa','فارسی'],['id','Bahasa Indonesia'],['ms','Bahasa Melayu'],['uk','Українська'],['el','Ελληνικά'],['he','עברית'],['vi','Tiếng Việt']];
  let translationLanguages = LANGS;
  const initialLang = (window.location.pathname === '/en/' || window.location.pathname === '/en') ? 'en' : 'ar';
  let currentLang = initialLang;
  let apiHealth = null;
  let apiWaking = false;
  let apiHealthPromise = null;
  let translationSupportsAuto = false;
  let currentTool = null;
  let selectedFiles = [];
  let signatureDrawn = false;
  const fileInput = $('#fileInput');

  function t(key){return (I18N[currentLang]&&I18N[currentLang][key]) || I18N.en[key] || I18N.ar[key] || key;}
  function updateApiStatus(){
    const node=$('#apiStatus');
    if(!node)return;
    const isArabic=currentLang==='ar';
    if(!apiHealth){
      node.textContent=apiWaking
        ? (isArabic?'الخادم يستيقظ الآن، قد يستغرق الاتصال لحظات...':'The server is waking up. Connection may take a little while...')
        : (isArabic?'جارٍ التحقق من خادم المعالجة...':'Checking document-processing server...');
      node.dataset.state='checking';
      return;
    }
    if(!apiHealth.ok){
      node.textContent=isArabic?'خادم المعالجة غير جاهز حالياً. الأدوات التي تعمل داخل المتصفح قد تظل متاحة.':'The processing server is not ready. Browser-based tools may still be available.';
      node.dataset.state='error';
      return;
    }
    const modules=[];
    if(apiHealth.libreoffice)modules.push(isArabic?'تحويل Word إلى PDF':'Word to PDF');
    if(apiHealth.qpdf)modules.push(isArabic?'حماية PDF وفتح القفل':'PDF protection and unlocking');
    node.textContent=isArabic
      ? 'خادم المعالجة متصل. '+(modules.length?'الخدمات الإضافية الجاهزة: '+modules.join('، ')+'.':'الأدوات الأساسية على الخادم متاحة.')
      : 'Processing server connected. '+(modules.length?'Additional ready services: '+modules.join(', ')+'.':'Core server tools are available.');
    node.dataset.state='ready';
  }
  function applyLanguage(lang){
    currentLang = I18N[lang] ? lang : 'en';
    document.documentElement.lang = currentLang;
    document.documentElement.dir = ['ar','ur'].includes(currentLang) ? 'rtl':'ltr';
    $('#uiLanguage').value = currentLang;
    $$('[data-i18n]').forEach(el=>{const key=el.dataset.i18n;if(t(key)!==key)el.innerHTML=t(key);});
    $$('[data-i18n-placeholder]').forEach(el=>el.placeholder=t(el.dataset.i18nPlaceholder));
    renderToolCards();
    updateApiStatus();
    if(currentTool) openTool(currentTool,false);
  }
  applyLanguage(initialLang);

  function refreshTranslationOptions(){
    const selectedSource=$('#sourceLang')?.value || 'en';
    renderOptions('translate');
    const sourceSelect=$('#sourceLang');
    if(sourceSelect && [...sourceSelect.options].some(option=>option.value===selectedSource)){
      sourceSelect.value=selectedSource;
    }
  }
  $('#uiLanguage').addEventListener('change',e=>{const lang=e.target.value;const englishPage=window.location.pathname==='/en/'||window.location.pathname==='/en';if(lang==='en'&&!englishPage){window.location.assign('/en/');return;}if(lang==='ar'&&englishPage){window.location.assign('/');return;}applyLanguage(lang);});
  const mobileMenu = $('#mobileMenu');
  if (mobileMenu) $$('.mobile-menu-panel a', mobileMenu).forEach(link => {
    link.addEventListener('click', () => mobileMenu.removeAttribute('open'));
  });
  $('#year').textContent = new Date().getFullYear();

  function renderToolCards(){
    const query=$('#toolSearch').value.trim().toLocaleLowerCase();
    let visibleCount=0;
    $$('.tool-card').forEach(card=>{
      let hay='';
      if(card.dataset.staticTool==='true'){
        hay=(card.textContent+' '+(card.dataset.search||'')).toLocaleLowerCase();
      }else{
        const meta=toolMeta[card.dataset.tool];
        if(!meta)return;
        card.querySelector('b').textContent=t(meta.title);
        card.querySelector('small').textContent=t(meta.desc);
        hay=(t(meta.title)+' '+t(meta.desc)+' '+card.dataset.tool).toLocaleLowerCase();
      }
      const visible=!query||hay.includes(query);
      card.classList.toggle('hidden',!visible);
      if(visible)visibleCount++;
    });
    $$('.tool-subgroup').forEach(group=>group.classList.toggle('hidden',group.querySelectorAll('.tool-card:not(.hidden)').length===0));
    $$('[data-tool-group]').forEach(group=>group.classList.toggle('hidden',group.querySelectorAll('.tool-card:not(.hidden)').length===0));
    $('#noResults').classList.toggle('hidden',visibleCount>0);
  }
  $('#toolSearch').addEventListener('input',renderToolCards);
  $$('.tool-card[data-tool]').forEach(card=>card.addEventListener('click',()=>openTool(card.dataset.tool)));
  $('#closeWorkspace').addEventListener('click',()=>$('#workspaceSection').classList.remove('visible'));

  function field(label,html,full=false,help=''){return `<div class="option-field ${full?'full':''}"><label>${label}</label>${html}${help?`<small class="option-help">${help}</small>`:''}</div>`;}
  function languageOptions(selected,allowAuto=false){return (allowAuto&&translationSupportsAuto?`<option value="auto">${t('opt_auto')}</option>`:'')+translationLanguages.map(([code,name])=>`<option value="${code}" ${selected===code?'selected':''}>${name}</option>`).join('');}
  function renderOptions(id){
    const p=$('#optionsPanel');let html='';
    if(['split','delete'].includes(id)) html+=field(t('opt_pages'),`<input id="pageSpec" placeholder="1-3,5,8-10">`,true,t('opt_pages_hint'));
    if(id==='rotate') html+=field(t('opt_degrees'),`<select id="rotation"><option value="90">90°</option><option value="180">180°</option><option value="270">270°</option></select>`)+field(t('opt_pages'),`<input id="pageSpec" placeholder="اتركه فارغاً لتدوير كل الصفحات">`,false,t('opt_pages_hint'));
    if(id==='reorder') html+=field(t('opt_order'),`<input id="pageOrder" placeholder="3,1,2,4">`,true,t('opt_order_hint'));
    if(id==='watermark') html+=field(t('opt_watermark'),`<input id="watermarkText" maxlength="80" placeholder="CONFIDENTIAL / سري">`,true);
    if(['protect','unlock'].includes(id)) html+=field(t('opt_password'),`<input id="password" type="password" autocomplete="new-password" minlength="4">`,true,t('opt_password_hint'));
    if(id==='sign') html+=field(t('opt_page'),`<input id="signPage" type="number" min="1" value="1">`)+field(t('opt_signature'),`<canvas class="signature-pad" id="signaturePad" width="900" height="260"></canvas><button id="clearSignature" type="button" class="browse-btn">${t('opt_clear')}</button>`,true);
    if(id==='ocr') html+=field(t('opt_ocr_lang'),`<input id="ocrLang" value="eng+ara" placeholder="eng+ara+fra">`,true,t('opt_ocr_hint'));
    if(id==='pdf-image') html+=field(t('opt_quality'),`<select id="imageScale"><option value="1">1×</option><option value="1.5" selected>1.5×</option><option value="2">2×</option><option value="3">3×</option></select>`);
    // PDF-to-Word uses one smart hybrid workflow; no extra mode chooser is shown.
    if(id==='translate'){
      html+=field(t('opt_source'),`<select id="sourceLang">${languageOptions('en',true)}</select>`)+field(t('opt_target'),`<select id="targetLang">${languageOptions('ar')}</select>`);
      html+=field(t('opt_ocr_lang'),`<input id="translateOcrLang" value="eng+ara" placeholder="eng+ara+fra">`,true,t('opt_ocr_hint'));
      html+=`<div class="option-field full"><label class="consent-line"><input type="checkbox" id="translationConsent"><span>${t('opt_translation_consent')}</span></label><small class="option-help">${t('translation_warning')}</small></div>`;
    }
    if(id==='dicom-pdf'){
      html+=`<div class="option-field full"><label class="consent-line"><input type="checkbox" id="dicomConsent"><span>${t('opt_dicom_consent')}</span></label><small class="option-help">${t('dicom_privacy_warning')}</small></div>`;
    }
    if(id==='dwg-pdf') html+=`<div class="option-field full"><small class="option-help">${t('dwg_limit_note')}</small></div>`;
    if(id==='excel-pdf') html+=`<div class="option-field full"><small class="option-help">${t('excel_pdf_note')}</small></div>`;
    if(id==='powerpoint-pdf') html+=`<div class="option-field full"><small class="option-help">${t('powerpoint_pdf_note')}</small></div>`;
    p.innerHTML=html;p.classList.toggle('hidden',!html);
    if(id==='sign') setupSignature();
    if(id==='translate') $('#targetLang').value=currentLang==='ar'?'en':'ar';
  }
  function openTool(id,scroll=true){
    currentTool=id;selectedFiles=[];fileInput.value='';
    const meta=toolMeta[id];
    $('#workspaceTitle').textContent=t(meta.title);$('#workspaceDescription').textContent=t(meta.desc);
    fileInput.accept=meta.accept;fileInput.multiple=!!meta.multiple;
    $('#fileList').classList.add('hidden');$('#fileList').innerHTML='';
    $('#resultBox').classList.add('hidden');$('#progressWrap').classList.add('hidden');
    $('#runTool').disabled=true;
    $('#acceptedFiles').textContent=`${meta.accept.replaceAll('.', '').toUpperCase()} · ${currentLang==='ar'?'حتى':'up to'} ${meta.maxMB||50} MB ${currentLang==='ar'?'للملف':'per file'}`;
    renderOptions(id);
    $('#workspaceSection').classList.add('visible');
    if(scroll) $('#workspaceSection').scrollIntoView({behavior:'smooth',block:'start'});
  }
  $('#browseFiles').addEventListener('click',()=>fileInput.click());
  $('#uploadArea').addEventListener('click',e=>{if(!e.target.closest('button'))fileInput.click();});
  fileInput.addEventListener('change',()=>setFiles([...fileInput.files]));
  const uploadArea=$('#uploadArea');
  ['dragenter','dragover'].forEach(ev=>uploadArea.addEventListener(ev,e=>{e.preventDefault();uploadArea.classList.add('dragover');}));
  ['dragleave','drop'].forEach(ev=>uploadArea.addEventListener(ev,e=>{e.preventDefault();uploadArea.classList.remove('dragover');}));
  uploadArea.addEventListener('drop',e=>setFiles([...e.dataTransfer.files]));
  function setFiles(files){
    if(!currentTool)return;
    const meta=toolMeta[currentTool];
    const incoming=meta.multiple?files:files.slice(0,1);
    selectedFiles=[];
    if(!incoming.length){renderFileList();$('#runTool').disabled=true;return;}
    if(meta.maxFiles && incoming.length>meta.maxFiles){fileInput.value='';renderFileList();$('#runTool').disabled=true;toast(currentLang==='ar'?`الحد الأقصى ${meta.maxFiles} ملفاً في العملية الواحدة`:`Maximum ${meta.maxFiles} files per operation`);return;}
    if(meta.maxTotalMB && incoming.reduce((sum,file)=>sum+file.size,0)>meta.maxTotalMB*1024*1024){fileInput.value='';renderFileList();$('#runTool').disabled=true;toast(currentLang==='ar'?`إجمالي الملفات يجب ألا يتجاوز ${meta.maxTotalMB} MB`:`Total selected files must not exceed ${meta.maxTotalMB} MB`);return;}
    const allowed=meta.accept.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
    const invalid=incoming.find(f=>!allowed.some(ext=>f.name.toLowerCase().endsWith(ext)));
    if(invalid){
      fileInput.value='';
      renderFileList();
      $('#runTool').disabled=true;
      toast(currentLang==='ar'?'نوع الملف غير مدعوم لهذه الأداة: '+invalid.name:'Unsupported file type for this tool: '+invalid.name);
      return;
    }
    const perFileLimit=(meta.maxMB||50)*1024*1024;
    const oversized=incoming.find(f=>f.size>perFileLimit);
    if(oversized){
      fileInput.value='';
      renderFileList();
      $('#runTool').disabled=true;
      toast(`${oversized.name}: ${currentLang==='ar'?'الحد الأقصى '+(meta.maxMB||50)+' MB':'maximum '+(meta.maxMB||50)+' MB'}`);
      return;
    }
    selectedFiles=incoming;
    renderFileList();$('#runTool').disabled=false;$('#resultBox').classList.add('hidden');
  }
  function renderFileList(){
    const list=$('#fileList');list.innerHTML='';
    if(!selectedFiles.length){list.classList.add('hidden');return;}
    list.classList.remove('hidden');
    selectedFiles.forEach((f,i)=>{const row=document.createElement('div');row.className='file-item';row.innerHTML=`<div class="file-meta"><span class="file-badge">${f.name.split('.').pop().slice(0,4).toUpperCase()}</span><div><b></b><small>${formatSize(f.size)}</small></div></div><button class="remove-file" aria-label="remove">×</button>`;row.querySelector('b').textContent=f.name;row.querySelector('button').addEventListener('click',()=>{selectedFiles.splice(i,1);renderFileList();$('#runTool').disabled=!selectedFiles.length;if(!selectedFiles.length)fileInput.value='';});list.appendChild(row);});
  }
  function formatSize(n){return n<1024*1024?`${(n/1024).toFixed(0)} KB`:`${(n/1024/1024).toFixed(2)} MB`;}
  function formatSizeExact(n){return n<1024*1024?`${(n/1024).toFixed(1)} KB`:`${(n/1024/1024).toFixed(2)} MB`;}
  function toast(message){const node=$('#toast');node.textContent=message;node.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>node.classList.remove('show'),3600);}
  function setProgress(value,label){$('#progressWrap').classList.remove('hidden');$('#progressPercent').textContent=`${Math.round(value)}%`;$('#progressBar').style.width=`${value}%`;if(label)$('#progressText').textContent=label;}
  function finishProgress(){setProgress(100,t('done'));}
  function showResult(blob,filename,notice=''){
    const url=URL.createObjectURL(blob);const box=$('#resultBox');box.innerHTML='';
    const msg=document.createElement('span');msg.textContent=notice||t('done');
    const link=document.createElement('a');link.href=url;link.download=filename;link.className='download-link';link.textContent=t('download');
    box.append(msg,link);box.classList.remove('hidden');
    link.addEventListener('click',()=>setTimeout(()=>URL.revokeObjectURL(url),60000),{once:true});
  }
  function outputName(file,suffix,ext='pdf'){return `${file.name.replace(/\.[^.]+$/,'')}_${suffix}.${ext}`;}
  async function loadPdf(file){try{return await pdfLib.PDFDocument.load(await file.arrayBuffer(),{ignoreEncryption:false});}catch(e){throw new Error(t('error_pdf'));}}
  function parsePageSpec(input,total){
    if(!input||!input.trim())return Array.from({length:total},(_,i)=>i);
    const set=new Set();
    for(const item of input.split(',')){
      const part=item.trim();if(!part)continue;
      const m=part.match(/^(\d+)\s*-\s*(\d+)$/);
      if(m){let a=Number(m[1]),b=Number(m[2]);if(a<1||b<1||a>total||b>total)return null;for(let i=Math.min(a,b);i<=Math.max(a,b);i++)set.add(i-1);}
      else if(/^\d+$/.test(part)){const n=Number(part);if(n<1||n>total)return null;set.add(n-1);}else return null;
    }
    return [...set].sort((a,b)=>a-b);
  }
  async function savePdf(doc,name){const bytes=await doc.save();showResult(new Blob([bytes],{type:'application/pdf'}),name);}
  function addWatermarkCanvas(text){
    const canvas=document.createElement('canvas');canvas.width=1300;canvas.height=230;const c=canvas.getContext('2d');c.clearRect(0,0,canvas.width,canvas.height);c.font='bold 90px "IBM Plex Sans Arabic", Arial, sans-serif';c.fillStyle='rgba(100,110,130,.28)';c.textAlign='center';c.textBaseline='middle';c.fillText(text,650,115,1250);return canvas;
  }
  async function runClientTool(id){
    if (['merge','split','delete','rotate','reorder','watermark','numbers','sign'].includes(id)) {
      await ensurePdfLib();
    }
    if (id === 'pdf-image') await Promise.all([ensurePdfJs(), ensureJsZip()]);
    if (id === 'ocr') {
      await ensureTesseract();
      const firstFile = selectedFiles[0];
      if (firstFile && (firstFile.type === 'application/pdf' || firstFile.name.toLowerCase().endsWith('.pdf'))) {
        await ensurePdfJs();
      }
    }
    const files=selectedFiles;
    if(id==='merge'){
      if(files.length<2)throw new Error(t('error_two'));const out=await pdfLib.PDFDocument.create();
      for(const f of files){const src=await loadPdf(f);const pages=await out.copyPages(src,src.getPageIndices());pages.forEach(p=>out.addPage(p));}
      return savePdf(out,`merged_${files.length}_files.pdf`);
    }
    if(['split','delete','rotate','reorder','watermark','numbers','sign'].includes(id)){
      if(files.length!==1)throw new Error(t('error_pdf_one'));const doc=await loadPdf(files[0]);const total=doc.getPageCount();
      if(id==='split'){
        const inds=parsePageSpec($('#pageSpec').value,total);if(!inds||!inds.length)throw new Error(t('error_pages'));
        const out=await pdfLib.PDFDocument.create();const pages=await out.copyPages(doc,inds);pages.forEach(p=>out.addPage(p));return savePdf(out,outputName(files[0],'pages'));
      }
      if(id==='delete'){
        const inds=parsePageSpec($('#pageSpec').value,total);if(!inds||inds.length===total||!inds.length)throw new Error(t('error_pages'));
        [...inds].sort((a,b)=>b-a).forEach(i=>doc.removePage(i));return savePdf(doc,outputName(files[0],'pages_removed'));
      }
      if(id==='rotate'){
        const spec=$('#pageSpec').value.trim();const inds=parsePageSpec(spec,total);if(!inds||!inds.length)throw new Error(t('error_pages'));
        const angle=Number($('#rotation').value);inds.forEach(i=>{const p=doc.getPage(i);p.setRotation(pdfLib.degrees((p.getRotation().angle+angle)%360));});return savePdf(doc,outputName(files[0],'rotated'));
      }
      if(id==='reorder'){
        const order=$('#pageOrder').value.split(',').map(x=>Number(x.trim())-1);if(order.length!==total||order.some(x=>!Number.isInteger(x)||x<0||x>=total)||new Set(order).size!==total)throw new Error(t('error_pages'));
        const out=await pdfLib.PDFDocument.create();const pages=await out.copyPages(doc,order);pages.forEach(p=>out.addPage(p));return savePdf(out,outputName(files[0],'reordered'));
      }
      if(id==='watermark'){
        const text=$('#watermarkText').value.trim();if(!text)throw new Error(t('error_select'));
        const canvas=addWatermarkCanvas(text);const png=await new Promise(r=>canvas.toBlob(r,'image/png'));const image=await doc.embedPng(await png.arrayBuffer());
        doc.getPages().forEach(page=>{const {width,height}=page.getSize();const w=width*.78,h=w*image.height/image.width;page.drawImage(image,{x:(width-w)/2,y:(height-h)/2,width:w,height:h,opacity:.6,rotate:pdfLib.degrees(-28)});});return savePdf(doc,outputName(files[0],'watermarked'));
      }
      if(id==='numbers'){
        const font=await doc.embedFont(pdfLib.StandardFonts.Helvetica);doc.getPages().forEach((page,i)=>{const {width}=page.getSize();page.drawText(String(i+1),{x:width/2-4,y:18,size:10,font,color:pdfLib.rgb(.35,.38,.45)});});return savePdf(doc,outputName(files[0],'numbered'));
      }
      if(id==='sign'){
        const canvas=$('#signaturePad');if(!signatureDrawn)throw new Error(t('error_signature'));const pageNo=Number($('#signPage').value||1);if(pageNo<1||pageNo>total)throw new Error(t('error_pages'));
        const png=await new Promise(r=>canvas.toBlob(r,'image/png'));const image=await doc.embedPng(await png.arrayBuffer());const page=doc.getPage(pageNo-1);const {width}=page.getSize();const w=Math.min(180,width*.35),h=w*image.height/image.width;page.drawImage(image,{x:45,y:45,width:w,height:h});return savePdf(doc,outputName(files[0],'signed'));
      }
    }
    if(id==='image-pdf'){
      if(!files.length)throw new Error(t('error_select'));const doc=await pdfLib.PDFDocument.create();
      for(const f of files){let bytes=await f.arrayBuffer();let type=f.type;
        if(type==='image/webp'){const image=await createImageBitmap(f);const c=document.createElement('canvas');c.width=image.width;c.height=image.height;c.getContext('2d').drawImage(image,0,0);bytes=await new Promise(r=>c.toBlob(r,'image/png')).then(b=>b.arrayBuffer());type='image/png';}
        const img=type==='image/png'?await doc.embedPng(bytes):await doc.embedJpg(bytes);const maxW=595.28,maxH=841.89,scale=Math.min(maxW/img.width,maxH/img.height);const w=img.width*scale,h=img.height*scale;const page=doc.addPage([maxW,maxH]);page.drawImage(img,{x:(maxW-w)/2,y:(maxH-h)/2,width:w,height:h});
      }return savePdf(doc,'images_converted.pdf');
    }
    if(id==='pdf-image'){
      const file=files[0];if(!file)throw new Error(t('error_select'));const scale=Number($('#imageScale').value||1.5);const task=window.pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())});const pdf=await task.promise;const zip=new window.JSZip();
      for(let n=1;n<=pdf.numPages;n++){setProgress((n-1)/pdf.numPages*90,`${t('processing')} ${n}/${pdf.numPages}`);const page=await pdf.getPage(n);const viewport=page.getViewport({scale});const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.9));zip.file(`page-${String(n).padStart(3,'0')}.jpg`,blob);}
      const blob=await zip.generateAsync({type:'blob'});showResult(blob,outputName(file,'images','zip'));return;
    }
    if(id==='ocr'){
      const f=files[0];if(!f)throw new Error(t('error_select'));const lang=$('#ocrLang').value.trim()||'eng';let text='';
      if(f.type==='application/pdf'||f.name.toLowerCase().endsWith('.pdf')){
        const pdf=await window.pdfjsLib.getDocument({data:new Uint8Array(await f.arrayBuffer())}).promise;
        for(let n=1;n<=pdf.numPages;n++){setProgress((n-1)/pdf.numPages*90,`${t('ocr_started')} ${n}/${pdf.numPages}`);const page=await pdf.getPage(n);const vp=page.getViewport({scale:2});const canvas=document.createElement('canvas');canvas.width=vp.width;canvas.height=vp.height;await page.render({canvasContext:canvas.getContext('2d'),viewport:vp}).promise;const rec=await window.Tesseract.recognize(canvas,lang,{logger:m=>{if(m.status==='recognizing text')setProgress(((n-1+m.progress)/pdf.numPages)*90,`${t('ocr_started')} ${n}/${pdf.numPages}`);}});text+=`\n\n--- Page ${n} ---\n${rec.data.text}`;}
      }else{const rec=await window.Tesseract.recognize(f,lang,{logger:m=>{if(m.status==='recognizing text')setProgress(m.progress*90,t('ocr_started'));}});text=rec.data.text;}
      const blob=new Blob([text],{type:'text/plain;charset=utf-8'});showResult(blob,outputName(f,'ocr','txt'));return;
    }
    throw new Error(t('error_server'));
  }
  async function extractPdfText(file, ocrLang='eng+ara'){
    await ensurePdfJs();
    const pdf=await window.pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;let text='';
    for(let n=1;n<=pdf.numPages;n++){
      setProgress((n-1)/pdf.numPages*35,`${t('translation_started')} ${n}/${pdf.numPages}`);
      const page=await pdf.getPage(n);const content=await page.getTextContent();const items=content.items.map(i=>i.str).filter(Boolean);
      let pageText=items.join(' ');
      // If a page has no selectable text, OCR that page in the visitor's browser.
      if(pageText.trim().length<3){
        await ensureTesseract();
        const viewport=page.getViewport({scale:2});const canvas=document.createElement('canvas');canvas.width=viewport.width;canvas.height=viewport.height;
        await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
        const recognized=await window.Tesseract.recognize(canvas,ocrLang,{logger:m=>{if(m.status==='recognizing text')setProgress(((n-1+m.progress)/pdf.numPages)*35,`${t('translation_started')} ${n}/${pdf.numPages}`);}});
        pageText=recognized.data.text||'';
      }
      text+=`\n\n[Page ${n}]\n`+pageText;
    }
    return text;
  }
  async function apiErrorMessage(response){
    let message=t('error_server');
    try{
      const data=await response.json();
      if(data&&typeof data.detail==='string'&&data.detail.trim())message=data.detail;
    }catch(_error){}
    if(response.status===429&&message===t('error_server')){
      message=currentLang==='ar'
        ?'تم تقييد الطلب مؤقتاً بواسطة بوابة الحماية. انتظر دقيقة ثم أعد المحاولة.'
        :'The security gateway is temporarily limiting requests. Please wait about a minute and try again.';
    }
    if(message===t('error_server')&&[502,503,504].includes(response.status)){
      message=currentLang==='ar'?'خادم المعالجة يستيقظ أو غير متاح مؤقتاً. أعد المحاولة بعد لحظات.':'The processing server is waking up or temporarily unavailable. Please retry in a moment.';
    }
    return message;
  }
  async function apiFile(path,file,extra={}){
    await ensureApiReady();
    const form=new FormData();form.append('file',file);Object.entries(extra).forEach(([k,v])=>form.append(k,v));
    const response=await fetch(apiUrl(path),{method:'POST',body:form});
    if(!response.ok)throw new Error(await apiErrorMessage(response));
    if(path==='/api/pdf/to-word'){
      const n=(name)=>Number(response.headers.get(name)||0);
      window.PDF_GLOBE_STRUCTURED_SUMMARY={editablePages:n('X-PDF-Globe-Structured-Editable-Pages'),tablePages:n('X-PDF-Globe-Structured-Table-Pages'),imagePages:n('X-PDF-Globe-Structured-Image-Pages')};
      window.PDF_GLOBE_HYBRID_SUMMARY={editablePages:n('X-PDF-Globe-Hybrid-Editable-Pages'),imagePages:n('X-PDF-Globe-Hybrid-Image-Pages')};
    }
    const blob=await response.blob();
    if(!blob.size)throw new Error(currentLang==='ar'?'أعاد الخادم ملفاً فارغاً. لم يتم تنزيل نتيجة غير صالحة.':'The server returned an empty file. No invalid result was downloaded.');
    if(path==='/api/pdf/compress'){
      blob.pdfGlobeCompression={
        result:response.headers.get('X-PDF-Globe-Compression-Result')||'unknown',
        originalBytes:Number(response.headers.get('X-PDF-Globe-Original-Bytes')||file.size),
        outputBytes:Number(response.headers.get('X-PDF-Globe-Output-Bytes')||blob.size)
      };
    }
    return blob;
  }
  async function runServerTool(id){
    const f=selectedFiles[0];if(!f)throw new Error(t('error_select'));
    if(id==='dicom-pdf'){
      if(!$('#dicomConsent').checked)throw new Error(t('dicom_consent_required'));
      await ensureApiReady();
      const form=new FormData();
      selectedFiles.forEach(file=>form.append('files',file));
      form.append('consent','true');
      const response=await fetch(apiUrl('/api/dicom/to-pdf'),{method:'POST',body:form});
      if(!response.ok)throw new Error(await apiErrorMessage(response));
      const blob=await response.blob();if(!blob.size)throw new Error(t('error_server'));
      showResult(blob,'dicom-images.pdf',t('dicom_output_note'));
      return;
    }
    if(id==='image-pdf'){
      await ensureApiReady();
      const form=new FormData();
      selectedFiles.forEach(file=>form.append('files',file));
      form.append('output_format','pdf');
      const response=await fetch(apiUrl('/api/image/convert'),{method:'POST',body:form});
      if(!response.ok)throw new Error(await apiErrorMessage(response));
      const blob=await response.blob();
      if(!blob.size)throw new Error(t('error_server'));
      showResult(blob,'images_converted.pdf');
      return;
    }
    if(id==='excel-pdf'){
      const blob=await apiFile('/api/office/excel-to-pdf',f);
      showResult(blob,outputName(f,'converted','pdf'));
      return;
    }
    if(id==='powerpoint-pdf'){
      const blob=await apiFile('/api/office/powerpoint-to-pdf',f);
      showResult(blob,outputName(f,'converted','pdf'));
      return;
    }
    if(id==='dwg-pdf'){
      const blob=await apiFile('/api/cad/dwg-to-pdf',f);
      showResult(blob,outputName(f,'converted','pdf'),t('dwg_limit_note'));
      return;
    }
    if(id==='compress'){
      const blob=await apiFile('/api/pdf/compress',f);
      const info=blob.pdfGlobeCompression||{originalBytes:f.size,outputBytes:blob.size};
      const before=Number(info.originalBytes||f.size);
      const after=Number(info.outputBytes||blob.size);
      const reduced=after<before;
      const saved=before>0?((before-after)/before*100).toFixed(1):'0.0';
      const details=t('compress_size_details')
        .replace('{before}',formatSizeExact(before))
        .replace('{after}',formatSizeExact(after))
        .replace('{saved}',saved);
      const notice=(reduced?t('compress_reduced'):t('compress_unchanged'))+' '+details;
      showResult(blob,outputName(f,reduced?'compressed':'original'),notice);
      return;
    }
    if(id==='pdf-word'){const mode='hybrid';const blob=await apiFile('/api/pdf/to-word',f,{mode});let notice=t(mode==='layout'?'word_layout_notice':mode==='hybrid'?'word_hybrid_notice':mode==='structured'?'word_structured_notice':'word_editable_notice');if(mode==='structured'&&window.PDF_GLOBE_STRUCTURED_SUMMARY){const s=window.PDF_GLOBE_STRUCTURED_SUMMARY;notice+=currentLang==='ar'?` الصفحات القابلة للتحرير: ${s.editablePages}؛ صفحات الجداول القابلة للتحرير: ${s.tablePages}؛ صفحات الصور الاحتياطية: ${s.imagePages}.`:` Editable pages: ${s.editablePages}; editable table pages: ${s.tablePages}; image fallback pages: ${s.imagePages}.`;}if(mode==='hybrid'&&window.PDF_GLOBE_HYBRID_SUMMARY){const s=window.PDF_GLOBE_HYBRID_SUMMARY;notice+=currentLang==='ar'?` الصفحات النصية القابلة للتحرير: ${s.editablePages}؛ الصفحات المحفوظة كصور: ${s.imagePages}.`:` Editable text pages: ${s.editablePages}; pages preserved as images: ${s.imagePages}.`;}showResult(blob,outputName(f,'converted','docx'),notice);return;}
    if(id==='word-pdf'){const blob=await apiFile('/api/word/to-pdf',f);showResult(blob,outputName(f,'converted'));return;}
    if(id==='repair'){const blob=await apiFile('/api/pdf/repair',f);showResult(blob,outputName(f,'repaired'));return;}
    if(id==='protect'||id==='unlock'){
      const password=$('#password').value;if(!password)throw new Error(t('error_password'));
      const blob=await apiFile(`/api/pdf/${id}`,f,{password});showResult(blob,outputName(f,id==='protect'?'protected':'unlocked'));return;
    }
    if(id==='translate'){
      if(!$('#translationConsent').checked)throw new Error(t('error_consent'));
      setProgress(5,t('translation_started'));const extracted=await extractPdfText(f,$('#translateOcrLang').value.trim()||'eng+ara');if(!extracted.trim())throw new Error('No text layer found. Run OCR first for scanned PDFs.');await ensureApiReady();
      const tr=await fetch(apiUrl('/api/translate'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:extracted,source:$('#sourceLang').value,target:$('#targetLang').value})});
      const data=await tr.json().catch(()=>({}));if(!tr.ok)throw new Error(await apiErrorMessage(tr));if(typeof data.translated_text!=='string'||!data.translated_text.trim())throw new Error(t('error_server'));setProgress(80,t('processing'));
      const doc=await fetch(apiUrl('/api/translate/docx'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({translated_text:data.translated_text,target:$('#targetLang').value})});if(!doc.ok)throw new Error(await apiErrorMessage(doc));
      const blob=await doc.blob();if(!blob.size)throw new Error(t('error_server'));showResult(blob,outputName(f,'translated','docx'),`${t('done')} ${t('translation_warning')}`);return;
    }
  }
  $('#runTool').addEventListener('click',async()=>{
    if(!currentTool||!selectedFiles.length)return;
    $('#runTool').disabled=true;$('#resultBox').classList.add('hidden');setProgress(2,t('working'));
    try{
      const client=['merge','split','delete','rotate','reorder','watermark','numbers','sign','pdf-image','ocr'];
      if(client.includes(currentTool))await runClientTool(currentTool);else await runServerTool(currentTool);
      finishProgress();
    }catch(err){toast(err.message||t('error_server'));$('#progressWrap').classList.add('hidden');}
    finally{$('#runTool').disabled=false;}
  });
  function setupSignature(){
    const canvas=$('#signaturePad');if(!canvas)return;const ctx=canvas.getContext('2d');ctx.lineWidth=6;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#17243c';
    const point=e=>{const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*canvas.width/r.width,y:(e.clientY-r.top)*canvas.height/r.height};};
    let drawing=false;canvas.addEventListener('pointerdown',e=>{drawing=true;canvas.setPointerCapture(e.pointerId);const p=point(e);ctx.beginPath();ctx.moveTo(p.x,p.y);});
    canvas.addEventListener('pointermove',e=>{if(!drawing)return;const p=point(e);ctx.lineTo(p.x,p.y);ctx.stroke();signatureDrawn=true;});
    canvas.addEventListener('pointerup',()=>drawing=false);canvas.addEventListener('pointercancel',()=>drawing=false);
    $('#clearSignature').addEventListener('click',()=>{ctx.clearRect(0,0,canvas.width,canvas.height);signatureDrawn=false;});
  }

  // Configure language direction and initial tool cards.
  applyLanguage(document.documentElement.lang || 'ar');
  // Deep links from SEO landing pages open the requested tool in the main workspace.
  const requestedTool = new URLSearchParams(window.location.search).get('tool');
  if (requestedTool && Object.prototype.hasOwnProperty.call(toolMeta, requestedTool)) {
    openTool(requestedTool, false);
  }
  // A free Render instance may sleep after inactivity. Retry its lightweight
  // health endpoint while it wakes instead of showing a false offline state
  // after the first temporary 503 response.
  async function ensureApiReady(){
    // Always make a fresh lightweight check before a server upload. A previous
    // healthy state may be stale because Render's free instance can sleep again.
    if(apiHealthPromise)return apiHealthPromise;
    apiHealthPromise=(async()=>{
      const deadline=Date.now()+95000;
      while(Date.now()<deadline){
        const controller=new AbortController();
        const timeoutId=setTimeout(()=>controller.abort(),Math.min(12000,Math.max(1000,deadline-Date.now())));
        let healthyData=null;
        try{
          const response=await fetch(apiUrl('/api/health'),{cache:'no-store',signal:controller.signal});
          if(response.ok){
            const data=await response.json();
            if(data&&data.ok===true)healthyData=data;
          }
        }catch(_error){
          // Network errors, timeouts and temporary Render 503 pages are retried.
        }finally{
          clearTimeout(timeoutId);
        }
        if(healthyData){
          apiHealth=healthyData;
          apiWaking=false;
          translationSupportsAuto=String(healthyData.translation_provider||'').startsWith('LibreTranslate');
          document.documentElement.dataset.apiReady='true';
          updateApiStatus();
          if(currentTool==='translate')refreshTranslationOptions();
          // Language discovery is optional; never block file processing on it.
          fetch(apiUrl('/api/languages'),{cache:'no-store'})
            .then(response=>response.ok?response.json():null)
            .then(data=>{
              if(data&&Array.isArray(data.languages)&&data.languages.length){
                translationLanguages=data.languages.map(x=>[x.code,x.name||x.code]);
                if(currentTool==='translate')refreshTranslationOptions();
              }
            })
            .catch(()=>{});
          return healthyData;
        }
        if(!apiWaking){
          apiWaking=true;
          updateApiStatus();
        }
        const pause=Math.min(5000,Math.max(0,deadline-Date.now()));
        if(pause<=0)break;
        await new Promise(resolve=>setTimeout(resolve,pause));
      }
      apiWaking=false;
      apiHealth={ok:false};
      document.documentElement.dataset.apiReady='false';
      updateApiStatus();
      throw new Error(currentLang==='ar'
        ? 'تعذر الاتصال بخادم المعالجة بعد محاولات متكررة. لم نرفع الملف؛ تحقق من الاتصال وأعد المحاولة.'
        : 'The processing server did not become ready after repeated checks. Your file was not uploaded; check your connection and try again.');
    })();
    try{
      return await apiHealthPromise;
    }finally{
      apiHealthPromise=null;
    }
  }
  function loadApiHealth(){ensureApiReady().catch(()=>{});}
  loadApiHealth();
})();
