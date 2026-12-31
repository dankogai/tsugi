// Checks a RegExp literal, `/source/switches`, as the RegExp of
// core.tsugi reads one: `rxParse` there and `checkRegExp` here go through a
// pattern in the same order and find the same first mistake, worded the
// same. Nothing here matches anything; core.tsugi compiles the pattern
// when the program runs.

// ---- Unicode names ----
const CATEGORIES =
  "Cc=Control=cntrl Cf=Format Co=Private_Use Cs=Surrogate Ll=Lowercase_Letter Lm=Modifier_Letter Lo=Other_Letter Lt=Titlecase_Letter Lu=Uppercase_Letter Mc=Spacing_Mark Me=Enclosing_Mark Mn=Nonspacing_Mark Nd=Decimal_Number=digit Nl=Letter_Number No=Other_Number Pc=Connector_Punctuation Pd=Dash_Punctuation Pe=Close_Punctuation Pf=Final_Punctuation Pi=Initial_Punctuation Po=Other_Punctuation Ps=Open_Punctuation Sc=Currency_Symbol Sk=Modifier_Symbol Sm=Math_Symbol So=Other_Symbol Zl=Line_Separator Zp=Paragraph_Separator Zs=Space_Separator C=Other Cn=Unassigned L=Letter LC=Cased_Letter M=Mark=Combining_Mark N=Number P=Punctuation=punct S=Symbol Z=Separator";
const SCRIPTS =
  "Adlm=Adlam Aghb=Caucasian_Albanian Ahom=Ahom Arab=Arabic Armi=Imperial_Aramaic Armn=Armenian Avst=Avestan Bali=Balinese Bamu=Bamum Bass=Bassa_Vah Batk=Batak Beng=Bengali Berf=Beria_Erfe Bhks=Bhaiksuki Bopo=Bopomofo Brah=Brahmi Brai=Braille Bugi=Buginese Buhd=Buhid Cakm=Chakma Cans=Canadian_Aboriginal Cari=Carian Cham=Cham Cher=Cherokee Chrs=Chorasmian Copt=Coptic=Qaac Cpmn=Cypro_Minoan Cprt=Cypriot Cyrl=Cyrillic Deva=Devanagari Diak=Dives_Akuru Dogr=Dogra Dsrt=Deseret Dupl=Duployan Egyp=Egyptian_Hieroglyphs Elba=Elbasan Elym=Elymaic Ethi=Ethiopic Gara=Garay Geor=Georgian Glag=Glagolitic Gong=Gunjala_Gondi Gonm=Masaram_Gondi Goth=Gothic Gran=Grantha Grek=Greek Gujr=Gujarati Gukh=Gurung_Khema Guru=Gurmukhi Hang=Hangul Hani=Han Hano=Hanunoo Hatr=Hatran Hebr=Hebrew Hira=Hiragana Hluw=Anatolian_Hieroglyphs Hmng=Pahawh_Hmong Hmnp=Nyiakeng_Puachue_Hmong Hrkt=Katakana_Or_Hiragana Hung=Old_Hungarian Ital=Old_Italic Java=Javanese Jurc=Jurchen Kali=Kayah_Li Kana=Katakana Kawi=Kawi Khar=Kharoshthi Khmr=Khmer Khoj=Khojki Kits=Khitan_Small_Script Knda=Kannada Krai=Kirat_Rai Kthi=Kaithi Lana=Tai_Tham Laoo=Lao Latn=Latin Lepc=Lepcha Limb=Limbu Lina=Linear_A Linb=Linear_B Lisu=Lisu Lyci=Lycian Lydi=Lydian Mahj=Mahajani Maka=Makasar Mand=Mandaic Mani=Manichaean Marc=Marchen Medf=Medefaidrin Mend=Mende_Kikakui Merc=Meroitic_Cursive Mero=Meroitic_Hieroglyphs Mlym=Malayalam Modi=Modi Mong=Mongolian Mroo=Mro Mtei=Meetei_Mayek Mult=Multani Mymr=Myanmar Nagm=Nag_Mundari Nand=Nandinagari Narb=Old_North_Arabian Nbat=Nabataean Newa=Newa Nkoo=Nko Nshu=Nushu Ogam=Ogham Olck=Ol_Chiki Onao=Ol_Onal Orkh=Old_Turkic Orya=Oriya Osge=Osage Osma=Osmanya Ougr=Old_Uyghur Palm=Palmyrene Pauc=Pau_Cin_Hau Pcun=Proto_Cuneiform Perm=Old_Permic Phag=Phags_Pa Phli=Inscriptional_Pahlavi Phlp=Psalter_Pahlavi Phnx=Phoenician Plrd=Miao Prti=Inscriptional_Parthian Rjng=Rejang Rohg=Hanifi_Rohingya Runr=Runic Samr=Samaritan Sarb=Old_South_Arabian Saur=Saurashtra Seal=Seal Sgnw=SignWriting Shaw=Shavian Shrd=Sharada Sidd=Siddham Sidt=Sidetic Sind=Khudawadi Sinh=Sinhala Sogd=Sogdian Sogo=Old_Sogdian Sora=Sora_Sompeng Soyo=Soyombo Sund=Sundanese Sunu=Sunuwar Sylo=Syloti_Nagri Syrc=Syriac Tagb=Tagbanwa Takr=Takri Tale=Tai_Le Talu=New_Tai_Lue Taml=Tamil Tang=Tangut Tavt=Tai_Viet Tayo=Tai_Yo Telu=Telugu Tfng=Tifinagh Tglg=Tagalog Thaa=Thaana Thai=Thai Tibt=Tibetan Tirh=Tirhuta Tnsa=Tangsa Todr=Todhri Tols=Tolong_Siki Toto=Toto Tutg=Tulu_Tigalari Ugar=Ugaritic Vaii=Vai Vith=Vithkuqi Wara=Warang_Citi Wcho=Wancho Xpeo=Old_Persian Xsux=Cuneiform Yezi=Yezidi Yiii=Yi Zanb=Zanabazar_Square Zinh=Inherited=Qaai Zyyy=Common Zzzz=Unknown";
const PROPERTIES =
  "AHex=ASCII_Hex_Digit Alpha=Alphabetic Bidi_C=Bidi_Control Bidi_M=Bidi_Mirrored CI=Case_Ignorable Cased CWCF=Changes_When_Casefolded CWCM=Changes_When_Casemapped CWL=Changes_When_Lowercased CWKCF=Changes_When_NFKC_Casefolded CWT=Changes_When_Titlecased CWU=Changes_When_Uppercased CE=Composition_Exclusion Dash DI=Default_Ignorable_Code_Point Dep=Deprecated Dia=Diacritic Emoji EComp=Emoji_Component EMod=Emoji_Modifier EBase=Emoji_Modifier_Base EPres=Emoji_Presentation XO_NFC=Expands_On_NFC XO_NFD=Expands_On_NFD XO_NFKC=Expands_On_NFKC XO_NFKD=Expands_On_NFKD ExtPict=Extended_Pictographic Ext=Extender Comp_Ex=Full_Composition_Exclusion Gr_Base=Grapheme_Base Gr_Ext=Grapheme_Extend Gr_Link=Grapheme_Link Hex=Hex_Digit Hyphen IDSB=IDS_Binary_Operator IDST=IDS_Trinary_Operator IDSU=IDS_Unary_Operator ID_Compat_Math_Continue ID_Compat_Math_Start IDC=ID_Continue IDS=ID_Start Ideo=Ideographic Join_C=Join_Control LOE=Logical_Order_Exception Lower=Lowercase Math MCM=Modifier_Combining_Mark NChar=Noncharacter_Code_Point Pat_Syn=Pattern_Syntax Pat_WS=Pattern_White_Space PCM=Prepended_Concatenation_Mark QMark=Quotation_Mark Radical RI=Regional_Indicator STerm=Sentence_Terminal SD=Soft_Dotted Term=Terminal_Punctuation UIdeo=Unified_Ideograph Upper=Uppercase VS=Variation_Selector WSpace=White_Space XIDC=XID_Continue XIDS=XID_Start";
const VALUED =
  "bc=Bidi_Class AL=Arabic_Letter AN=Arabic_Number B=Paragraph_Separator BN=Boundary_Neutral CS=Common_Separator EN=European_Number ES=European_Separator ET=European_Terminator FSI=First_Strong_Isolate L=Left_To_Right LRE=Left_To_Right_Embedding LRI=Left_To_Right_Isolate LRO=Left_To_Right_Override NSM=Nonspacing_Mark ON=Other_Neutral PDF=Pop_Directional_Format PDI=Pop_Directional_Isolate R=Right_To_Left RLE=Right_To_Left_Embedding RLI=Right_To_Left_Isolate RLO=Right_To_Left_Override S=Segment_Separator WS=White_Space;blk=Block Adlam Aegean_Numbers Ahom Alchemical=Alchemical_Symbols Alphabetic_PF=Alphabetic_Presentation_Forms Anatolian_Hieroglyphs Ancient_Greek_Music=Ancient_Greek_Musical_Notation Ancient_Greek_Numbers Ancient_Symbols Arabic Arabic_Ext_A=Arabic_Extended_A Arabic_Ext_B=Arabic_Extended_B Arabic_Ext_C=Arabic_Extended_C Arabic_Math=Arabic_Mathematical_Alphabetic_Symbols Arabic_PF_A=Arabic_Presentation_Forms_A=Arabic_Presentation_Forms-A Arabic_PF_B=Arabic_Presentation_Forms_B Arabic_Sup=Arabic_Supplement Archaic_Cuneiform_Numerals Armenian Arrows ASCII=Basic_Latin Avestan Balinese Bamum Bamum_Sup=Bamum_Supplement Bassa_Vah Batak Bengali Bengali_Sup=Bengali_Supplement Beria_Erfe Bhaiksuki Block_Elements Bopomofo Bopomofo_Ext=Bopomofo_Extended Box_Drawing Brahmi Braille=Braille_Patterns Buginese Buhid Byzantine_Music=Byzantine_Musical_Symbols Carian Caucasian_Albanian Chakma Cham Cherokee Cherokee_Sup=Cherokee_Supplement Chess_Symbols Chorasmian CJK=CJK_Unified_Ideographs CJK_Compat=CJK_Compatibility CJK_Compat_Forms=CJK_Compatibility_Forms CJK_Compat_Ideographs=CJK_Compatibility_Ideographs CJK_Compat_Ideographs_Sup=CJK_Compatibility_Ideographs_Supplement CJK_Ext_A=CJK_Unified_Ideographs_Extension_A CJK_Ext_B=CJK_Unified_Ideographs_Extension_B CJK_Ext_C=CJK_Unified_Ideographs_Extension_C CJK_Ext_D=CJK_Unified_Ideographs_Extension_D CJK_Ext_E=CJK_Unified_Ideographs_Extension_E CJK_Ext_F=CJK_Unified_Ideographs_Extension_F CJK_Ext_G=CJK_Unified_Ideographs_Extension_G CJK_Ext_H=CJK_Unified_Ideographs_Extension_H CJK_Ext_I=CJK_Unified_Ideographs_Extension_I CJK_Ext_J=CJK_Unified_Ideographs_Extension_J CJK_Radicals_Sup=CJK_Radicals_Supplement CJK_Strokes CJK_Symbols=CJK_Symbols_And_Punctuation Compat_Jamo=Hangul_Compatibility_Jamo Control_Pictures Coptic Coptic_Epact_Numbers Counting_Rod=Counting_Rod_Numerals Cuneiform Cuneiform_Numbers=Cuneiform_Numbers_And_Punctuation Currency_Symbols Cypriot_Syllabary Cypro_Minoan Cyrillic Cyrillic_Ext_A=Cyrillic_Extended_A Cyrillic_Ext_B=Cyrillic_Extended_B Cyrillic_Ext_C=Cyrillic_Extended_C Cyrillic_Ext_D=Cyrillic_Extended_D Cyrillic_Sup=Cyrillic_Supplement=Cyrillic_Supplementary Deseret Devanagari Devanagari_Ext=Devanagari_Extended Devanagari_Ext_A=Devanagari_Extended_A Diacriticals=Combining_Diacritical_Marks Diacriticals_Ext=Combining_Diacritical_Marks_Extended Diacriticals_For_Symbols=Combining_Diacritical_Marks_For_Symbols=Combining_Marks_For_Symbols Diacriticals_Sup=Combining_Diacritical_Marks_Supplement Dingbats Dives_Akuru Dogra Domino=Domino_Tiles Duployan Early_Dynastic_Cuneiform Egyptian_Hieroglyph_Format_Controls Egyptian_Hieroglyphs Egyptian_Hieroglyphs_Ext_A=Egyptian_Hieroglyphs_Extended_A Elbasan Elymaic Emoticons Enclosed_Alphanum=Enclosed_Alphanumerics Enclosed_Alphanum_Sup=Enclosed_Alphanumeric_Supplement Enclosed_CJK=Enclosed_CJK_Letters_And_Months Enclosed_Ideographic_Sup=Enclosed_Ideographic_Supplement Ethiopic Ethiopic_Ext=Ethiopic_Extended Ethiopic_Ext_A=Ethiopic_Extended_A Ethiopic_Ext_B=Ethiopic_Extended_B Ethiopic_Sup=Ethiopic_Supplement Garay Geometric_Shapes Geometric_Shapes_Ext=Geometric_Shapes_Extended Georgian Georgian_Ext=Georgian_Extended Georgian_Sup=Georgian_Supplement Glagolitic Glagolitic_Sup=Glagolitic_Supplement Gothic Grantha Greek=Greek_And_Coptic Greek_Ext=Greek_Extended Gujarati Gunjala_Gondi Gurmukhi Gurung_Khema Half_And_Full_Forms=Halfwidth_And_Fullwidth_Forms Half_Marks=Combining_Half_Marks Hangul=Hangul_Syllables Hanifi_Rohingya Hanunoo Hatran Hebrew High_PU_Surrogates=High_Private_Use_Surrogates High_Surrogates Hiragana IDC=Ideographic_Description_Characters Ideographic_Symbols=Ideographic_Symbols_And_Punctuation Imperial_Aramaic Indic_Number_Forms=Common_Indic_Number_Forms Indic_Siyaq_Numbers Inscriptional_Pahlavi Inscriptional_Parthian IPA_Ext=IPA_Extensions Jamo=Hangul_Jamo Jamo_Ext_A=Hangul_Jamo_Extended_A Jamo_Ext_B=Hangul_Jamo_Extended_B Javanese Jurchen Jurchen_Radicals Kaithi Kaktovik_Numerals Kana_Ext_A=Kana_Extended_A Kana_Ext_B=Kana_Extended_B Kana_Sup=Kana_Supplement Kanbun Kangxi=Kangxi_Radicals Kannada Katakana Katakana_Ext=Katakana_Phonetic_Extensions Kawi Kayah_Li Kharoshthi Khitan_Small_Script Khmer Khmer_Symbols Khojki Khudawadi Kirat_Rai Lao Latin_1_Sup=Latin_1_Supplement=Latin_1 Latin_Ext_A=Latin_Extended_A Latin_Ext_Additional=Latin_Extended_Additional Latin_Ext_B=Latin_Extended_B Latin_Ext_C=Latin_Extended_C Latin_Ext_D=Latin_Extended_D Latin_Ext_E=Latin_Extended_E Latin_Ext_F=Latin_Extended_F Latin_Ext_G=Latin_Extended_G Lepcha Letterlike_Symbols Limbu Linear_A Linear_B_Ideograms Linear_B_Syllabary Lisu Lisu_Sup=Lisu_Supplement Low_Surrogates Lycian Lydian Mahajani Mahjong=Mahjong_Tiles Makasar Malayalam Mandaic Manichaean Marchen Masaram_Gondi Math_Alphanum=Mathematical_Alphanumeric_Symbols Math_Operators=Mathematical_Operators Mayan_Numerals Medefaidrin Meetei_Mayek Meetei_Mayek_Ext=Meetei_Mayek_Extensions Mende_Kikakui Meroitic_Cursive Meroitic_Hieroglyphs Miao Misc_Arrows=Miscellaneous_Symbols_And_Arrows Misc_Arrows_Ext=Miscellaneous_Symbols_And_Arrows_Extended Misc_Math_Symbols_A=Miscellaneous_Mathematical_Symbols_A Misc_Math_Symbols_B=Miscellaneous_Mathematical_Symbols_B Misc_Pictographs=Miscellaneous_Symbols_And_Pictographs Misc_Symbols=Miscellaneous_Symbols Misc_Symbols_Sup=Miscellaneous_Symbols_Supplement Misc_Technical=Miscellaneous_Technical Modi Modifier_Letters=Spacing_Modifier_Letters Modifier_Tone_Letters Mongolian Mongolian_Sup=Mongolian_Supplement Mro Multani Music=Musical_Symbols Music_Sup=Musical_Symbols_Supplement Myanmar Myanmar_Ext_A=Myanmar_Extended_A Myanmar_Ext_B=Myanmar_Extended_B Myanmar_Ext_C=Myanmar_Extended_C Nabataean Nag_Mundari Nandinagari NB=No_Block New_Tai_Lue Newa NKo Number_Forms Nushu Nyiakeng_Puachue_Hmong OCR=Optical_Character_Recognition Ogham Ol_Chiki Ol_Onal Old_Hungarian Old_Italic Old_North_Arabian Old_Permic Old_Persian Old_Sogdian Old_South_Arabian Old_Turkic Old_Uyghur Oriya Ornamental_Dingbats Osage Osmanya Ottoman_Siyaq_Numbers Pahawh_Hmong Palmyrene Pau_Cin_Hau Phags_Pa Phaistos=Phaistos_Disc Phoenician Phonetic_Ext=Phonetic_Extensions Phonetic_Ext_Sup=Phonetic_Extensions_Supplement Playing_Cards Psalter_Pahlavi PUA=Private_Use_Area=Private_Use Punctuation=General_Punctuation Rejang Rumi=Rumi_Numeral_Symbols Runic Samaritan Saurashtra Seal Sharada Sharada_Sup=Sharada_Supplement Shavian Shorthand_Format_Controls Siddham Sidetic Sinhala Sinhala_Archaic_Numbers Small_Forms=Small_Form_Variants Small_Kana_Ext=Small_Kana_Extension Sogdian Sora_Sompeng Soyombo Specials Sundanese Sundanese_Sup=Sundanese_Supplement Sunuwar Sup_Arrows_A=Supplemental_Arrows_A Sup_Arrows_B=Supplemental_Arrows_B Sup_Arrows_C=Supplemental_Arrows_C Sup_Math_Operators=Supplemental_Mathematical_Operators Sup_PUA_A=Supplementary_Private_Use_Area_A Sup_PUA_B=Supplementary_Private_Use_Area_B Sup_Punctuation=Supplemental_Punctuation Sup_Symbols_And_Pictographs=Supplemental_Symbols_And_Pictographs Super_And_Sub=Superscripts_And_Subscripts Sutton_SignWriting Syloti_Nagri Symbols_And_Pictographs_Ext_A=Symbols_And_Pictographs_Extended_A Symbols_For_Legacy_Computing Symbols_For_Legacy_Computing_Sup=Symbols_For_Legacy_Computing_Supplement Syriac Syriac_Sup=Syriac_Supplement Tagalog Tagbanwa Tags Tai_Le Tai_Tham Tai_Viet Tai_Xuan_Jing=Tai_Xuan_Jing_Symbols Tai_Yo Takri Tamil Tamil_Sup=Tamil_Supplement Tangsa Tangut Tangut_Components Tangut_Components_Sup=Tangut_Components_Supplement Tangut_Sup=Tangut_Supplement Telugu Thaana Thai Tibetan Tifinagh Tirhuta Todhri Tolong_Siki Toto Transport_And_Map=Transport_And_Map_Symbols Tulu_Tigalari UCAS=Unified_Canadian_Aboriginal_Syllabics=Canadian_Syllabics UCAS_Ext=Unified_Canadian_Aboriginal_Syllabics_Extended UCAS_Ext_A=Unified_Canadian_Aboriginal_Syllabics_Extended_A Ugaritic Vai Vedic_Ext=Vedic_Extensions Vertical_Forms Vithkuqi VS=Variation_Selectors VS_Sup=Variation_Selectors_Supplement Wancho Warang_Citi Yezidi Yi_Radicals Yi_Syllables Yijing=Yijing_Hexagram_Symbols Zanabazar_Square Znamenny_Music=Znamenny_Musical_Notation;age=Age 1.1=V1_1 2.0=V2_0 2.1=V2_1 3.0=V3_0 3.1=V3_1 3.2=V3_2 4.0=V4_0 4.1=V4_1 5.0=V5_0 5.1=V5_1 5.2=V5_2 6.0=V6_0 6.1=V6_1 6.2=V6_2 6.3=V6_3 7.0=V7_0 8.0=V8_0 9.0=V9_0 10.0=V10_0 11.0=V11_0 12.0=V12_0 12.1=V12_1 13.0=V13_0 14.0=V14_0 15.0=V15_0 15.1=V15_1 16.0=V16_0 17.0=V17_0 18.0=V18_0 NA=Unassigned;ea=East_Asian_Width A=Ambiguous F=Fullwidth H=Halfwidth N=Neutral Na=Narrow W=Wide;lb=Line_Break AI=Ambiguous AK=Aksara AL=Alphabetic AP=Aksara_Prebase AS=Aksara_Start B2=Break_Both BA=Break_After BB=Break_Before BK=Mandatory_Break CB=Contingent_Break CJ=Conditional_Japanese_Starter CL=Close_Punctuation CM=Combining_Mark CP=Close_Parenthesis CR=Carriage_Return EB=E_Base EM=E_Modifier EX=Exclamation GL=Glue H2 H3 HH=Unambiguous_Hyphen HL=Hebrew_Letter HY=Hyphen ID=Ideographic IN=Inseparable=Inseperable IS=Infix_Numeric JL JT JV LF=Line_Feed NL=Next_Line NS=Nonstarter NU=Numeric OP=Open_Punctuation PO=Postfix_Numeric PR=Prefix_Numeric QU=Quotation RI=Regional_Indicator SA=Complex_Context SG=Surrogate SP=Space SY=Break_Symbols VF=Virama_Final VI=Virama WJ=Word_Joiner XX=Unknown ZW=ZWSpace ZWJ;GCB=Grapheme_Cluster_Break CN=Control CR EB=E_Base EBG=E_Base_GAZ EM=E_Modifier EX=Extend GAZ=Glue_After_Zwj L LF LV LVT PP=Prepend RI=Regional_Indicator SM=SpacingMark T V XX=Other ZWJ;WB=Word_Break CR DQ=Double_Quote EB=E_Base EBG=E_Base_GAZ EM=E_Modifier EX=ExtendNumLet Extend FO=Format GAZ=Glue_After_Zwj HL=Hebrew_Letter KA=Katakana LE=ALetter LF MB=MidNumLet ML=MidLetter MN=MidNum NL=Newline NU=Numeric RI=Regional_Indicator SQ=Single_Quote WSegSpace XX=Other ZWJ;SB=Sentence_Break AT=ATerm CL=Close CR EX=Extend FO=Format LE=OLetter LF LO=Lower NU=Numeric SC=SContinue SE=Sep SP=Sp ST=STerm UP=Upper XX=Other;vo=Vertical_Orientation R=Rotated Tr=Transformed_Rotated Tu=Transformed_Upright U=Upright;InSC=Indic_Syllabic_Category Avagraha Bindu Brahmi_Joining_Number Cantillation_Mark Consonant Consonant_Dead Consonant_Final Consonant_Head_Letter Consonant_Initial_Postfixed Consonant_Killer Consonant_Medial Consonant_Placeholder Consonant_Preceding_Repha Consonant_Prefixed Consonant_Subjoined Consonant_Succeeding_Repha Consonant_With_Stacker Gemination_Mark Invisible_Stacker Joiner Modifying_Letter Non_Joiner Nukta Number Number_Joiner Other Pure_Killer Register_Shifter Reordering_Killer Syllable_Modifier Tone_Letter Tone_Mark Virama Visarga Vowel Vowel_Dependent Vowel_Independent;InPC=Indic_Positional_Category Bottom Bottom_And_Left Bottom_And_Right Left Left_And_Right NA=Not_Applicable Overstruck Right Top Top_And_Bottom Top_And_Bottom_And_Left Top_And_Bottom_And_Right Top_And_Left Top_And_Left_And_Right Top_And_Right Visual_Order_Left;hst=Hangul_Syllable_Type L=Leading_Jamo LV=LV_Syllable LVT=LVT_Syllable NA=Not_Applicable T=Trailing_Jamo V=Vowel_Jamo;ccc=Canonical_Combining_Class 0=NR=Not_Reordered 1=OV=Overlay 6=HANR=Han_Reading 7=NK=Nukta 8=KV=Kana_Voicing 9=VR=Virama 10=CCC10 11=CCC11 12=CCC12 13=CCC13 14=CCC14 15=CCC15 16=CCC16 17=CCC17 18=CCC18 19=CCC19 20=CCC20 21=CCC21 22=CCC22 23=CCC23 24=CCC24 25=CCC25 26=CCC26 27=CCC27 28=CCC28 29=CCC29 30=CCC30 31=CCC31 32=CCC32 33=CCC33 34=CCC34 35=CCC35 36=CCC36 84=CCC84 91=CCC91 103=CCC103 107=CCC107 118=CCC118 122=CCC122 129=CCC129 130=CCC130 132=CCC132 133=CCC133 200=ATBL=Attached_Below_Left 202=ATB=Attached_Below 214=ATA=Attached_Above 216=ATAR=Attached_Above_Right 218=BL=Below_Left 220=B=Below 222=BR=Below_Right 224=L=Left 226=R=Right 228=AL=Above_Left 230=A=Above 232=AR=Above_Right 233=DB=Double_Below 234=DA=Double_Above 240=IS=Iota_Subscript;dt=Decomposition_Type Can=Canonical=can Com=Compat=com Enc=Circle=enc Fin=Final=fin Font=font Fra=Fraction=fra Init=Initial=init Iso=Isolated=iso Med=Medial=med Nar=Narrow=nar Nb=Nobreak=nb None=none Sml=Small=sml Sqr=Square=sqr Sub=sub Sup=Super=sup Vert=Vertical=vert Wide=wide;nt=Numeric_Type De=Decimal Di=Digit None Nu=Numeric;nv=Numeric_Value NaN -1/2 0 1/320 1/160 1/80 1/64 1/40 1/32 3/80 3/64 1/20 1/16 1/12 1/10 1/9 1/8 1/7 3/20 1/6 3/16 1/5 1/4 1/3 3/8 2/5 5/12 1/2 7/12 3/5 5/8 2/3 3/4 4/5 5/6 7/8 11/12 1 3/2 2 5/2 3 7/2 4 9/2 5 11/2 6 13/2 7 15/2 8 17/2 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40 41 42 43 44 45 46 47 48 49 50 60 70 80 90 100 200 300 400 500 600 700 800 900 1000 2000 3000 4000 5000 6000 7000 8000 9000 10000 20000 30000 40000 50000 60000 70000 80000 90000 100000 200000 216000 300000 400000 432000 500000 600000 700000 800000 900000 1000000 10000000 20000000 100000000 1000000000 10000000000 1000000000000 10000000000000000;jt=Joining_Type C=Join_Causing D=Dual_Joining L=Left_Joining R=Right_Joining T=Transparent U=Non_Joining;jg=Joining_Group African_Feh African_Noon African_Qaf Ain Alaph Alef Beh Beth Burushaski_Yeh_Barree Crown_Ain Crown_Beh Crown_Feh Crown_Hah Crown_Heh Crown_Kaf Crown_Meem Crown_Sad Crown_Seen Crown_Tah Dal Dalath_Rish E Farsi_Yeh Fe Feh Final_Semkath Gaf Gamal Hah Hanifi_Rohingya_Kinna_Ya Hanifi_Rohingya_Pa He Heh Heh_Goal Heth Kaf Kaph Kashmiri_Yeh Khaph Knotted_Heh Lam Lamadh Malayalam_Bha Malayalam_Ja Malayalam_Lla Malayalam_Llla Malayalam_Nga Malayalam_Nna Malayalam_Nnna Malayalam_Nya Malayalam_Ra Malayalam_Ssa Malayalam_Tta Manichaean_Aleph Manichaean_Ayin Manichaean_Beth Manichaean_Daleth Manichaean_Dhamedh Manichaean_Five Manichaean_Gimel Manichaean_Heth Manichaean_Hundred Manichaean_Kaph Manichaean_Lamedh Manichaean_Mem Manichaean_Nun Manichaean_One Manichaean_Pe Manichaean_Qoph Manichaean_Resh Manichaean_Sadhe Manichaean_Samekh Manichaean_Taw Manichaean_Ten Manichaean_Teth Manichaean_Thamedh Manichaean_Twenty Manichaean_Waw Manichaean_Yodh Manichaean_Zayin Meem Mim No_Joining_Group Noon Nun Nya Pe Qaf Qaph Reh Reversed_Pe Rohingya_Yeh Sad Sadhe Seen Semkath Shin Straight_Waw Swash_Kaf Syriac_Waw Tah Taw Teh_Marbuta Teh_Marbuta_Goal=Hamza_On_Heh_Goal Teth Thin_Noon Thin_Yeh Vertical_Tail Waw Yeh Yeh_Barree Yeh_With_Tail Yudh Yudh_He Zain Zhain;bpt=Bidi_Paired_Bracket_Type c=Close n=None o=Open;InCB=Indic_Conjunct_Break Consonant Extend Linker None;NFD_QC=NFD_Quick_Check N=No Y=Yes;NFC_QC=NFC_Quick_Check M=Maybe N=No Y=Yes;NFKD_QC=NFKD_Quick_Check N=No Y=Yes;NFKC_QC=NFKC_Quick_Check M=Maybe N=No Y=Yes";
// ---- end of Unicode names ----

type Node =
  | { k: "unit" }
  | { k: "seq"; xs: Node[] }
  | { k: "alt"; xs: Node[] }
  | { k: "group"; x: Node }
  | { k: "repeat"; x: Node; low: number; high: number }
  | { k: "zero" } // an assertion or a lookaround
  | { k: "ref" }; // a back reference

// The fewest and the most units `n` matches, the most -1 if it has no
// limit, as core.tsugi's `rxSpan` has it.
function span(n: Node): [number, number] {
  switch (n.k) {
    case "unit":
      return [1, 1];
    case "zero":
      return [0, 0];
    case "ref":
      return [0, -1];
    case "group":
      return span(n.x);
    case "seq": {
      let low = 0;
      let high = 0;
      for (const x of n.xs) {
        const [a, b] = span(x);
        low += a;
        high = high < 0 || b < 0 ? -1 : high + b;
      }
      return [low, high];
    }
    case "alt": {
      let [low, high] = span(n.xs[0]);
      for (const x of n.xs) {
        const [a, b] = span(x);
        if (a < low) low = a;
        if (b < 0 || high < 0) high = -1;
        else if (b > high) high = b;
      }
      return [low, high];
    }
    case "repeat": {
      const [a, b] = span(n.x);
      const most = b === 0 || n.high === 0
        ? 0
        : b < 0 || n.high < 0
        ? -1
        : b * n.high;
      return [a * n.low, most];
    }
  }
}

const POSIX = [
  "alnum",
  "alpha",
  "ascii",
  "blank",
  "cntrl",
  "digit",
  "graph",
  "lower",
  "print",
  "punct",
  "space",
  "upper",
  "word",
  "xdigit",
];

const isDigit = (c: number) => c >= 48 && c <= 57;
const isHex = (c: number) =>
  isDigit(c) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102);
const isWord = (c: number) =>
  isDigit(c) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95;
const show = (c: number) => String.fromCodePoint(c);

// Graphemes, as core.tsugi's `graphemeEnd` makes them; Intl.Segmenter
// does the same work.
const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

// Names as core.tsugi's `rxLoose` compares them.
const loose = (n: string) =>
  [...n].filter((c) => !" _-\t\n\v\f\r".includes(c)).map((c) =>
    c >= "A" && c <= "Z" ? c.toLowerCase() : c
  ).join("");

const named = (names: string, n: string) =>
  names.split(" ").some((v) => v.split("=").some((x) => loose(x) === loose(n)));

// Whether `\p{name}` is a property, as `rxPropertyOf` decides.
function isProperty(name: string): boolean {
  const at = [...name].findIndex((c) => c === "=" || c === ":");
  if (at >= 0) {
    const key = loose(name.slice(0, at));
    const value = name.slice(at + 1);
    if (key === "gc" || key === "generalcategory") {
      return named(CATEGORIES, value);
    }
    if (
      key === "sc" || key === "script" || key === "scx" ||
      key === "scriptextensions"
    ) return named(SCRIPTS, value);
    if (key === "in" || key === "presentin") {
      const ages = valued("age")!.split(" ");
      return ages.slice(0, -1).some((v) =>
        v.split("=").some((x) => loose(x) === loose(value))
      );
    }
    if (key === "nv" || key === "numericvalue") {
      const want = ratio(value);
      return loose(value) === "nan" ||
        want !== undefined && valued("nv")!.split(" ").slice(1).some((v) => {
            const r = ratio(v)!;
            return r[0] === want[0] && r[1] === want[1];
          });
    }
    const values = valued(key);
    return values !== undefined && named(values, value);
  }
  const v = loose(name);
  return ["any", "ascii", "l&", "xan", "xwd", "xps", "xsp", "xuc"].includes(
    v,
  ) ||
    named(CATEGORIES, name) || named(PROPERTIES, name) ||
    named(SCRIPTS, name) ||
    v.length > 2 && v.startsWith("in") && named(valued("blk")!, v.slice(2));
}

// A number such as `5`, `-1/2` or `0.25`, spaces and `_` passed over and
// `\/` read as `/`, as
// a fraction in its lowest terms, as core.tsugi's `rxRatio` reads it.
function ratio(text: string): [bigint, bigint] | undefined {
  const t = text.replace(/[ _]/g, "").replaceAll("\\/", "/");
  const m = t.match(/^(-?)(\d+)(?:([./])(\d+))?$/);
  if (!m) return undefined;
  if (m[2].length + (m[4]?.length ?? 0) > 18) return undefined;
  let num = BigInt(m[2]);
  let den = 1n;
  if (m[3] === ".") {
    num = num * 10n ** BigInt(m[4].length) + BigInt(m[4]);
    den = 10n ** BigInt(m[4].length);
  } else if (m[3] === "/") {
    den = BigInt(m[4]);
    if (den === 0n) return undefined;
  }
  let a = num;
  let b = den;
  while (b !== 0n) [a, b] = [b, a % b];
  if (a === 0n) a = 1n;
  return [m[1] === "-" ? -num / a : num / a, den / a];
}

// The names of the values of the property with values `key`, as
// core.tsugi's `rxValued` finds them.
function valued(key: string): string | undefined {
  for (const section of VALUED.split(";")) {
    const cut = section.indexOf(" ");
    if (section.slice(0, cut).split("=").some((n) => loose(n) === key)) {
      return section.slice(cut + 1);
    }
  }
  return undefined;
}

// The groups that `(*name:...)` makes, as core.tsugi's `rxAssertionNames`
// has them, two names each.
const ASSERTIONS = [
  "pla",
  "positive_lookahead",
  "nla",
  "negative_lookahead",
  "plb",
  "positive_lookbehind",
  "nlb",
  "negative_lookbehind",
  "atomic",
  "atomic",
  "sr",
  "script_run",
  "asr",
  "atomic_script_run",
  "napla",
  "non_atomic_positive_lookahead",
  "naplb",
  "non_atomic_positive_lookbehind",
];

// The settings at the start of a pattern, as `rxIsSetting` has them.
const SETTINGS = [
  "LF",
  "CR",
  "CRLF",
  "ANYCRLF",
  "ANY",
  "NUL",
  "UTF",
  "UCP",
  "NOTEMPTY",
  "NOTEMPTY_ATSTART",
  "NO_AUTO_POSSESS",
  "NO_DOTSTAR_ANCHOR",
  "NO_JIT",
  "NO_START_OPT",
  "LIMIT_MATCH",
  "LIMIT_DEPTH",
  "LIMIT_HEAP",
  "LIMIT_RECURSION",
  "BSR_ANYCRLF",
  "BSR_UNICODE",
  "CASELESS_RESTRICT",
  "TURKISH_CASING",
];

const VERBS = [
  "FAIL",
  "F",
  "ACCEPT",
  "COMMIT",
  "PRUNE",
  "SKIP",
  "THEN",
  "MARK",
  "",
];

// Why `source` with `switches` is not a pattern, or undefined if it is.
export function checkRegExp(
  source: string,
  switches: string,
): string | undefined {
  const sw = { i: false, m: false, s: false, x: false, xx: false, n: false };
  let bytesMode = false;
  let unicode = false;
  for (const s of switches) {
    if (s === "x") {
      sw.xx = sw.x;
      sw.x = true;
    } else if (s === "i" || s === "m" || s === "s" || s === "n") {
      sw[s] = true;
    } else if (s === "b") bytesMode = true;
    else if (s === "u") unicode = true;
    else return "unknown switch `" + s + "`";
  }
  if (bytesMode && unicode) {
    return "the switches `b` and `u` cannot both be on";
  }
  const cps = [...source].map((c) => c.codePointAt(0)!);
  let i = 0;
  let error: string | undefined;
  let groups = 0;
  const names = new Map<string, number[]>();
  let dupNames = false;
  // (*CASELESS_RESTRICT) and (*TURKISH_CASING).
  let restrict = false;
  let turkish = false;
  const refs: number[] = [];
  const namedRefs: string[] = [];
  let flags = { ...sw };
  const call: Node = { k: "ref" };

  const failed = (why: string) => {
    if (error === undefined) error = why;
    i = cps.length;
  };
  const more = () => i < cps.length;
  const peek = (k: number) => i + k < cps.length ? cps[i + k] : -1;
  const eat = (c: number) => {
    if (peek(0) !== c) return false;
    i++;
    return true;
  };
  const skip = () => {
    if (!flags.x) return;
    while (more()) {
      const c = cps[i];
      if (c === 35) { while (more() && cps[i] !== 10) i++; }
      else if (c === 32 || (c >= 9 && c <= 13)) i++;
      else return;
    }
  };
  const text = (from: number, to: number) =>
    String.fromCodePoint(...cps.slice(from, to));

  // The units of literal code points: graphemes, or bytes.
  const units = (pending: number[]): Node[] => {
    if (error !== undefined) return [];
    if (bytesMode) return pending.map(() => ({ k: "unit" }));
    const s = String.fromCodePoint(...pending);
    return [...segmenter.segment(s)].map(() => ({ k: "unit" }));
  };

  const number = (from: number): [number, number] => {
    let j = from;
    let n = 0;
    while (j < cps.length && isDigit(cps[j])) {
      if (n <= 1000000) n = n * 10 + cps[j] - 48;
      j++;
    }
    return [n, j];
  };

  const quantifier = (): [number, number] | undefined => {
    const c = peek(0);
    let low = 0;
    let high = -1;
    if (c === 42) i++;
    else if (c === 43) {
      low = 1;
      i++;
    } else if (c === 63) {
      high = 1;
      i++;
    } else if (c === 123) {
      const [a, j] = number(i + 1);
      const first = j > i + 1;
      let k = j;
      let b = 0;
      let second = false;
      let comma = false;
      if (k < cps.length && cps[k] === 44) {
        comma = true;
        const [m, l] = number(k + 1);
        second = l > k + 1;
        b = m;
        k = l;
      }
      if (k >= cps.length || cps[k] !== 125 || (!first && !second)) {
        return undefined;
      }
      const written = text(i, k + 1);
      i = k + 1;
      low = first ? a : 0;
      high = !comma ? a : second ? b : -1;
      if (low > 65535 || high > 65535) {
        failed("a count is at most 65535");
        return undefined;
      }
      if (high >= 0 && high < low) {
        failed("the counts of `" + written + "` are out of order");
        return undefined;
      }
    } else return undefined;
    if (!eat(63)) eat(43);
    return [low, high];
  };

  const name = (close: number): string => {
    const start = i;
    while (more() && isWord(cps[i])) i++;
    const end = i;
    if (end === start || isDigit(cps[start]) || !eat(close)) {
      failed(
        "a group name is letters, digits and `_`, not first a digit, " +
          "and then `" + show(close) + "`",
      );
      return "";
    }
    return text(start, end);
  };

  const codePoint = (n: number) => {
    if (bytesMode && n > 255) {
      failed("in bytes mode, a byte is at most `\\xff`");
    } else if (n > 0x10ffff) failed("a code point is at most `\\x{10ffff}`");
    else if (!bytesMode && n >= 0xd800 && n <= 0xdfff) {
      failed("no text has a surrogate in it");
    }
  };

  const octalFrom = (n: number, more_: number): number => {
    let k = 0;
    while (k < more_ && more() && cps[i] >= 48 && cps[i] <= 55) {
      n = n * 8 + cps[i] - 48;
      i++;
      k++;
    }
    codePoint(n);
    return n;
  };

  // After `\`: a code point, "set" for a set, or a node.
  const escape = (inClass: boolean): number | "set" | Node => {
    if (!more()) {
      failed("`\\` ends the pattern");
      return 0;
    }
    const c = cps[i++];
    if ("dDwWsShHvV".includes(show(c))) return "set";
    const simple = "tnrfea".indexOf(show(c));
    if (simple >= 0) return [9, 10, 13, 12, 27, 7][simple];
    if (c === 120) {
      let n = 0;
      if (eat(123)) {
        const start = i;
        while (more() && isHex(cps[i])) {
          if (n <= 0x10ffff) n = n * 16 + parseInt(show(cps[i]), 16);
          i++;
        }
        if (i === start || !eat(125)) {
          failed("`\\x{` is followed by hex digits and `}`");
          return 0;
        }
      } else {
        if (!more() || !isHex(cps[i])) {
          failed("`\\x` is followed by hex digits or `{`");
          return 0;
        }
        let k = 0;
        while (k < 2 && more() && isHex(cps[i])) {
          n = n * 16 + parseInt(show(cps[i]), 16);
          i++;
          k++;
        }
      }
      codePoint(n);
      return n;
    }
    if (c === 111) {
      if (!eat(123)) {
        failed("`\\o` is followed by `{` and octal digits");
        return 0;
      }
      const start = i;
      let n = 0;
      while (more() && cps[i] >= 48 && cps[i] <= 55) {
        if (n <= 0x10ffff) n = n * 8 + cps[i] - 48;
        i++;
      }
      if (i === start || !eat(125)) {
        failed("`\\o{` is followed by octal digits and `}`");
        return 0;
      }
      codePoint(n);
      return n;
    }
    if (c === 99) {
      const x = peek(0);
      if (x < 32 || x > 126) {
        failed("`\\c` needs printable ASCII after it");
        return 0;
      }
      i++;
      return (x >= 97 && x <= 122 ? x - 32 : x) ^ 64;
    }
    if (c === 48) return octalFrom(0, 2);
    if (c === 78 && peek(0) === 123 && peek(1) === 85 && peek(2) === 43) {
      i += 3;
      const start = i;
      let n = 0;
      while (more() && isHex(cps[i])) {
        if (n <= 0x10ffff) n = n * 16 + parseInt(show(cps[i]), 16);
        i++;
      }
      if (i === start || !eat(125)) {
        failed("`\\N{U+` is followed by hex digits and `}`");
        return 0;
      }
      if (bytesMode) {
        failed("`\\N{U+...}` is not for bytes mode");
        return 0;
      }
      codePoint(n);
      return n;
    }
    if (c === 112 || c === 80) {
      let n = "";
      if (eat(123)) {
        while (peek(0) === 32 || (peek(0) >= 9 && peek(0) <= 13)) i++;
        eat(94);
        const start = i;
        while (more() && cps[i] !== 125) i++;
        if (!more()) {
          failed("`\\p{` is not closed");
          return 0;
        }
        n = text(start, i);
        i++;
      } else {
        const l = peek(0);
        if (!((l >= 65 && l <= 90) || (l >= 97 && l <= 122))) {
          failed("`\\p` is followed by a letter or `{name}`");
          return 0;
        }
        n = show(l);
        i++;
      }
      if (isProperty(n)) return "set";
      failed("`\\p{" + n + "}` is not a property");
      return 0;
    }
    if (inClass) {
      if (c === 98) return 8;
      if (c >= 49 && c <= 55) return octalFrom(c - 48, 2);
      if (c < 128 && isWord(c)) {
        failed("`\\" + show(c) + "` is not an escape in a class");
        return 0;
      }
      return c;
    }
    if (c === 78 || c === 88) return { k: "unit" };
    if (c === 67) {
      if (!bytesMode) failed("`\\C` is only for bytes mode");
      return { k: "unit" };
    }
    if (c === 82) {
      return bytesMode
        ? {
          k: "alt",
          xs: [{ k: "seq", xs: [{ k: "unit" }, { k: "unit" }] }, { k: "unit" }],
        }
        : { k: "unit" };
    }
    if ("bBAzZGK".includes(show(c))) return { k: "zero" };
    if (c === 69) return { k: "seq", xs: [] };
    if (c >= 49 && c <= 57) {
      const [n, j] = number(i - 1);
      i = j;
      refs.push(n);
      return { k: "ref" };
    }
    if (c === 103) {
      const open = peek(0);
      if (open === 60 || open === 39) {
        const close = open === 60 ? 62 : 39;
        i++;
        const d = peek(0);
        if (isDigit(d) || ((d === 43 || d === 45) && isDigit(peek(1)))) {
          if (groupNumber(close) < 0) return 0;
          return call;
        }
        namedRefs.push(name(close));
        return call;
      }
      const braced = eat(123);
      const minus = eat(45);
      const [n, j] = number(i);
      if (j > i) {
        i = j;
        if (braced && !eat(125)) {
          failed("`\\g{` is not closed");
          return 0;
        }
        let group = n;
        if (minus) {
          group = groups - n + 1;
          if (n === 0 || group < 1) {
            failed("a relative reference goes back past the first group");
            return 0;
          }
        }
        refs.push(group);
        return { k: "ref" };
      }
      if (braced && !minus) {
        namedRefs.push(name(125));
        return { k: "ref" };
      }
      failed("`\\g` is followed by a group number or `{name}`");
      return 0;
    }
    if (c === 107) {
      const open = peek(0);
      const close = open === 60
        ? 62
        : open === 39
        ? 39
        : open === 123
        ? 125
        : -1;
      if (close < 0) {
        failed("`\\k` is followed by `<name>`, `'name'` or `{name}`");
        return 0;
      }
      i++;
      namedRefs.push(name(close));
      return { k: "ref" };
    }
    if (c < 128 && isWord(c)) {
      failed("`\\" + show(c) + "` is not an escape");
      return 0;
    }
    return c;
  };

  // In `(?xx)`, spaces and tabs in a class are passed over.
  const skipInClass = () => {
    while (flags.xx && more() && (cps[i] === 32 || cps[i] === 9)) i++;
  };

  // `[:name:]` or `[:^name:]`, at `[:`, which it passes; false if it is
  // not one.
  const posixClass = (): boolean => {
    let j = i + 2;
    if (j < cps.length && cps[j] === 94) j++;
    const start = j;
    while (j < cps.length && cps[j] >= 97 && cps[j] <= 122) j++;
    if (j + 1 >= cps.length || cps[j] !== 58 || cps[j + 1] !== 93) {
      return false;
    }
    const n = text(start, j);
    if (POSIX.includes(n)) {
      i = j + 2;
      return true;
    }
    failed("`[:" + n + ":]` is not a class");
    return false;
  };

  // `(?[...])`, after `(?[`, as core.tsugi's `.extendedClass` reads it.
  const extendedClass = (): Node => {
    const xx = flags.xx;
    flags.xx = true;
    setUnion();
    flags.xx = xx;
    if (error !== undefined) return { k: "seq", xs: [] };
    if (!eat(93) || !eat(41)) {
      failed("`(?[` ends with `])`");
      return { k: "seq", xs: [] };
    }
    return { k: "unit" };
  };

  const setUnion = () => {
    setBoth();
    while (error === undefined) {
      skipInClass();
      const c = peek(0);
      if (c !== 124 && c !== 43 && c !== 45 && c !== 94) break;
      i++;
      setBoth();
    }
  };

  const setBoth = () => {
    setOne();
    while (error === undefined) {
      skipInClass();
      if (!eat(38)) break;
      setOne();
    }
  };

  const setOne = (): void => {
    skipInClass();
    const c = peek(0);
    if (c < 0) {
      failed("`(?[` is not closed");
      return;
    }
    i++;
    if (c === 33) return setOne();
    if (c === 40) {
      setUnion();
      skipInClass();
      if (error === undefined && !eat(41)) {
        failed("a `(` in `(?[` is not closed");
      }
      return;
    }
    if (c === 91) {
      if (peek(0) === 58) {
        i--;
        if (posixClass()) return;
        if (error !== undefined) return;
        i++;
      }
      klass();
      return;
    }
    if (c === 92) {
      escape(true);
      return;
    }
    i--;
    if ([93, 41, 38, 124, 43, 45, 94].includes(c)) {
      failed("a class is missing before `" + show(c) + "` in `(?[`");
    } else {
      failed(
        "`" + show(c) + "` in `(?[` is not in a class: write `[" + show(c) +
          "]`",
      );
    }
  };

  const klass = (): Node => {
    eat(94);
    let first = true;
    while (true) {
      skipInClass();
      if (!more()) {
        failed("`[` is not closed");
        return { k: "seq", xs: [] };
      }
      const c = cps[i];
      if (c === 93 && !first) {
        i++;
        break;
      }
      first = false;
      if (c === 91 && peek(1) === 58) {
        if (posixClass()) continue;
        if (error !== undefined) return { k: "seq", xs: [] };
      }
      if (c === 92 && peek(1) === 81) {
        i += 2;
        while (more() && !(cps[i] === 92 && peek(1) === 69)) i++;
        if (more()) i += 2;
        continue;
      }
      let lo = -1;
      if (c === 92) {
        i++;
        const e = escape(true);
        if (typeof e === "number") lo = e;
        if (lo < 0) continue;
      } else {
        lo = c;
        i++;
      }
      skipInClass();
      if (peek(0) === 45 && peek(1) >= 0 && peek(1) !== 93) {
        i++;
        skipInClass();
        let hi = -1;
        const d = cps[i];
        if (d === 92) {
          i++;
          const e = escape(true);
          if (typeof e === "number") hi = e;
        } else if (!(d === 91 && peek(1) === 58)) {
          hi = d;
          i++;
        }
        if (error !== undefined) return { k: "seq", xs: [] };
        if (hi < 0) {
          failed("a range in a class must end in a code point");
          return { k: "seq", xs: [] };
        }
        if (hi < lo) {
          failed(
            "the range `" + show(lo) + "-" + show(hi) + "` is out of order",
          );
          return { k: "seq", xs: [] };
        }
      }
    }
    return { k: "unit" };
  };

  const repeatable = (n: Node) =>
    n.k !== "zero" && !(n.k === "seq" && n.xs.length === 0);
  // What is in a group that captures nothing, as core.tsugi's `rxGrouped`.
  const grouped = (n: Node): Node => repeatable(n) ? n : { k: "seq", xs: [n] };

  // In `(?|...)`, `reset` is the number of the last group before it, and
  // each choice numbers its groups from there.
  const choices = (reset = -1): Node[] => {
    const was = { ...flags };
    const alts = [sequence()];
    let most = groups;
    while (eat(124)) {
      if (reset >= 0) {
        most = Math.max(most, groups);
        groups = reset;
      }
      alts.push(sequence());
    }
    groups = Math.max(groups, most);
    flags = was;
    if (!eat(41)) failed("`(` is not closed");
    return alts;
  };

  const body = (): Node => {
    const alts = choices();
    return alts.length === 1 ? alts[0] : { k: "alt", xs: alts };
  };

  function groupNumber(close: number): number {
    const plus = eat(43);
    const minus = !plus && eat(45);
    const [n, j] = number(i);
    i = j;
    if (close >= 0 && !eat(close)) {
      failed("a group number is followed by `" + show(close) + "`");
      return -1;
    }
    let g = n;
    if (plus) {
      g = groups + n;
      if (n === 0) {
        failed("a relative reference goes forward by 1 or more");
        return -1;
      }
    } else if (minus) {
      g = groups - n + 1;
      if (n === 0 || g < 1) {
        failed("a relative reference goes back past the first group");
        return -1;
      }
    }
    refs.push(g);
    return g;
  }

  // A list of groups, after its `(`, up to its `)`, for the list of
  // `what`, as core.tsugi's `.groupList` reads it; false if it is wrong.
  const groupList = (what: string): boolean => {
    while (true) {
      const c = peek(0);
      if (isDigit(c) || ((c === 43 || c === 45) && isDigit(peek(1)))) {
        if (groupNumber(-1) < 0) return false;
      } else if (c === 60 || c === 39) {
        i++;
        const n = name(c === 60 ? 62 : 39);
        if (error !== undefined) return false;
        namedRefs.push(n);
      } else {
        failed(
          "a group in the list of " + what +
            " is `n`, `+n`, `-n`, `<name>` or `'name'`",
        );
        return false;
      }
      if (eat(41)) return true;
      if (!eat(44)) {
        failed("the groups of " + what + " are `,` apart, and end with `)`");
        return false;
      }
    }
  };

  // The list of groups a call keeps, after its `(`, and the `)` after it.
  const keepList = (): Node | undefined => {
    if (!groupList("a call")) return undefined;
    if (!eat(41)) {
      failed("a call and its list of groups end with `)`");
      return undefined;
    }
    return call;
  };

  const branches = (): Node | undefined => {
    const alts = choices();
    if (alts.length > 2) {
      failed("a condition has at most two choices");
      return undefined;
    }
    const zero: Node = { k: "zero" };
    const other: Node = alts.length === 2 ? alts[1] : { k: "seq", xs: [] };
    return {
      k: "alt",
      xs: [{ k: "seq", xs: [zero, alts[0]] }, { k: "seq", xs: [zero, other] }],
    };
  };

  const condition = (): Node | undefined => {
    const c = peek(0);
    const d = peek(1);
    if (c === 63 && d === 67) {
      i += 2;
      callout();
      if (error !== undefined) return undefined;
      if (peek(0) !== 40 || peek(1) !== 63) {
        failed("a callout in a condition is followed by an assertion");
        return undefined;
      }
      i++;
      return condition();
    }
    if (c === 63) {
      const e = peek(2);
      if (d === 61 || d === 33) {
        i += 2;
        body();
        return branches();
      }
      if (d === 60 && (e === 61 || e === 33)) {
        i += 3;
        const b = body();
        behind(b);
        return branches();
      }
      failed("`(?(?` is followed by `=`, `!`, `<=` or `<!`");
      return undefined;
    }
    if (isDigit(c) || ((c === 43 || c === 45) && isDigit(d))) {
      if (groupNumber(41) < 0) return undefined;
    } else if (c === 60 || c === 39) {
      i++;
      namedRefs.push(name(c === 60 ? 62 : 39));
      if (!eat(41)) {
        failed("the condition of `(?(` ends with `)`");
        return undefined;
      }
    } else if (c === 82 && (d === 41 || d === 38 || isDigit(d))) {
      i++;
      if (eat(38)) namedRefs.push(name(41));
      else if (isDigit(d)) {
        if (groupNumber(41) < 0) return undefined;
      } else i++;
    } else if (
      i + 7 <= cps.length && text(i, i + 7) === "VERSION" &&
      (peek(7) === 61 || peek(7) === 62)
    ) {
      i += 7;
      eat(62);
      if (!eat(61)) {
        failed("`(?(VERSION` is followed by `=` or `>=`");
        return undefined;
      }
      const [, j] = number(i);
      let k = j;
      if (j > i && k < cps.length && cps[k] === 46) {
        const [, l] = number(k + 1);
        if (l === k + 1 || l > k + 3) {
          failed("a version has one or two digits after its `.`");
          return undefined;
        }
        k = l;
      }
      if (j === i || k >= cps.length || cps[k] !== 41) {
        failed("`(?(VERSION` has a version such as `10.43`, and then `)`");
        return undefined;
      }
      i = k + 1;
      return branches();
    } else if (i + 7 <= cps.length && text(i, i + 7) === "DEFINE)") {
      i += 7;
      const alts = choices();
      if (alts.length > 1) {
        failed("`(?(DEFINE)` has only one choice");
        return undefined;
      }
      return { k: "zero" };
    } else {
      namedRefs.push(name(41));
    }
    if (error !== undefined) return undefined;
    return branches();
  };

  const named = (close: number): Node => {
    const n = name(close);
    if (error !== undefined) return { k: "seq", xs: [] };
    const g = groups + 1;
    const gs = names.get(n) ?? [];
    const has = gs.includes(g);
    if (gs.length > 0 && !has && !dupNames) {
      failed("the group name `" + n + "` is used twice");
      return { k: "seq", xs: [] };
    }
    for (const [other, k] of names) {
      if (other !== n && k.includes(g)) {
        failed("group " + g + " has two names");
        return { k: "seq", xs: [] };
      }
    }
    groups = g;
    if (!has) names.set(n, [...gs, g]);
    return { k: "group", x: body() };
  };

  // A verb or a group that begins with `(*`, which is passed.
  const verb = (): Node | undefined => {
    const start = i;
    while (more() && cps[i] !== 41 && cps[i] !== 58) i++;
    if (!more()) {
      failed("`(*` is not closed");
      return undefined;
    }
    const n = text(start, i);
    let arg = "";
    if (eat(58)) {
      const k = ASSERTIONS.indexOf(n);
      if (k >= 0) {
        const b = body();
        const kind = Math.floor(k / 2);
        if (kind === 2 || kind === 3 || kind === 8) return behind(b);
        if (kind === 4 || kind === 5 || kind === 6) return { k: "group", x: b };
        return { k: "zero" };
      }
      if (n === "scs" || n === "scan_substring") {
        if (!eat(40)) {
          failed("`(*scs:` is followed by a list of groups, such as `(1)`");
          return undefined;
        }
        if (!groupList("`(*scs:`")) return undefined;
        body();
        return { k: "zero" };
      }
      const from = i;
      while (more() && cps[i] !== 41) i++;
      if (!more()) {
        failed("`(*` is not closed");
        return undefined;
      }
      arg = text(from, i);
      if (arg === "") {
        failed("the name after `(*" + n + ":` is empty");
        return undefined;
      }
      if (n !== "" && n.charCodeAt(0) >= 97) {
        failed("`(*" + n + ":` is not a kind of group");
        return undefined;
      }
    }
    i++;
    if (!VERBS.includes(n)) {
      const written = "`(*" + n + ")`";
      failed(
        written +
          (SETTINGS.includes(n)
            ? " goes at the start of the pattern"
            : " is not a verb"),
      );
      return undefined;
    }
    if ((n === "MARK" || n === "") && arg === "") {
      failed("`(*MARK)` needs a name: `(*MARK:name)`");
      return undefined;
    }
    return { k: "zero" };
  };

  // The settings at the start of a pattern, such as (*UCP).
  const settings = () => {
    while (peek(0) === 40 && peek(1) === 42) {
      let j = i + 2;
      while (
        j < cps.length && ((cps[j] >= 65 && cps[j] <= 90) || cps[j] === 95)
      ) {
        j++;
      }
      const n = text(i + 2, j);
      if (!SETTINGS.includes(n)) return;
      let value = -1;
      if (j < cps.length && cps[j] === 61) {
        const [v, k] = number(j + 1);
        if (k === j + 1) {
          failed("`(*" + n + "=` is followed by digits and `)`");
          return;
        }
        value = v;
        j = k;
      }
      if (j >= cps.length || cps[j] !== 41) {
        failed("`(*" + n + "` is not closed");
        return;
      }
      i = j + 1;
      const limits = n.length > 6 && n.startsWith("LIMIT_");
      if (limits && value < 0) {
        failed("`(*" + n + ")` needs a number: `(*" + n + "=n)`");
        return;
      }
      if (!limits && value >= 0) {
        failed("`(*" + n + ")` takes no number");
        return;
      }
      if (n === "UTF" && bytesMode) {
        failed("`(*UTF)` cannot be on in bytes mode");
        return;
      }
      if (n === "TURKISH_CASING" && bytesMode) {
        failed("`(*TURKISH_CASING)` is not for bytes mode");
        return;
      }
      if (n === "TURKISH_CASING" || n === "CASELESS_RESTRICT") {
        if (n === "TURKISH_CASING" ? restrict : turkish) {
          failed(
            "`(*CASELESS_RESTRICT)` and `(*TURKISH_CASING)` cannot both " +
              "be on",
          );
          return;
        }
        if (n === "TURKISH_CASING") turkish = true;
        else restrict = true;
      }
    }
  };

  const behind = (n: Node): Node => {
    const alts = n.k === "alt" ? n.xs : [n];
    for (const a of alts) {
      const [low, high] = span(a);
      if (high < 0) failed("a lookbehind must have a limit to its length");
      else if (low !== high && high > 255) {
        failed("a lookbehind of more than one length is at most 255 long");
      }
    }
    return { k: "zero" };
  };

  const group = (): Node | undefined => {
    if (eat(42)) return verb();
    if (!eat(63)) {
      if (flags.n) return grouped(body());
      groups++;
      return { k: "group", x: body() };
    }
    const c = peek(0);
    const d = peek(1);
    if (c === 58) {
      i++;
      return grouped(body());
    }
    if (c === 62) {
      i++;
      return { k: "group", x: body() };
    }
    if (c === 61 || c === 33) {
      i++;
      body();
      return { k: "zero" };
    }
    if (c === 60 && (d === 61 || d === 33)) {
      i += 2;
      return behind(body());
    }
    if (c === 42) {
      i++;
      body();
      return { k: "zero" };
    }
    if (c === 60 && d === 42) {
      i += 2;
      return behind(body());
    }
    if (c === 60 || c === 39) {
      i++;
      return named(c === 60 ? 62 : 39);
    }
    if (c === 80 && d === 60) {
      i += 2;
      return named(62);
    }
    if (c === 80 && d === 61) {
      i += 2;
      namedRefs.push(name(41));
      return { k: "ref" };
    }
    if (c === 35) {
      while (more() && cps[i] !== 41) i++;
      if (!eat(41)) failed("`(?#` is not closed");
      return undefined;
    }
    if (c === 124) {
      i++;
      const alts = choices(groups);
      return alts.length === 1 ? alts[0] : { k: "alt", xs: alts };
    }
    if (c === 82 && (d === 41 || d === 40)) {
      i += 2;
      return d === 40 ? keepList() : call;
    }
    if (c === 38 || (c === 80 && d === 62)) {
      i += c === 38 ? 1 : 2;
      let j = i;
      while (j < cps.length && isWord(cps[j])) j++;
      if (j < cps.length && cps[j] === 40) {
        namedRefs.push(name(40));
        return keepList();
      }
      namedRefs.push(name(41));
      return call;
    }
    if (isDigit(c) || ((c === 43 || c === 45) && isDigit(d))) {
      if (groupNumber(-1) < 0) return undefined;
      if (eat(40)) return keepList();
      if (!eat(41)) {
        failed("a group number is followed by `)`");
        return undefined;
      }
      return call;
    }
    if (c === 91) {
      i++;
      return extendedClass();
    }
    if (c === 40) {
      i++;
      return condition();
    }
    if (c === 67) {
      i++;
      return callout();
    }
    let on = true;
    const set = { ...flags };
    let dups = dupNames;
    let caret = false;
    const start = i;
    while (more() && cps[i] !== 41 && cps[i] !== 58) {
      const s = show(cps[i]);
      if (s === "-") {
        if (caret) {
          failed("`-` cannot follow `(?^`");
          return undefined;
        }
        on = false;
      } else if (s === "^" && i === start) {
        caret = true;
        for (const f of ["i", "m", "s", "x", "xx", "n"] as const) {
          set[f] = false;
        }
      } else if (s === "J") dups = on;
      else if (s === "r") {
        // `(?r)` changes how case folds, not how the pattern reads.
        if (on && turkish) {
          failed("`(?r)` and `(*TURKISH_CASING)` cannot both be on");
          return undefined;
        }
      } else if (s === "a") {
        if (i + 1 < cps.length && "DSWPT".includes(show(cps[i + 1]))) i++;
      } else if (s === "x") {
        set.x = on;
        if (!on) set.xx = false;
        else if (peek(1) === 120) {
          set.xx = true;
          i++;
        }
      } else if (s === "i" || s === "m" || s === "s" || s === "n") {
        set[s] = on;
      } else if (s === "b" || s === "u") {
        failed("`" + s + "` cannot be switched inside a pattern");
        return undefined;
      } else if (i === start) {
        failed("`(?" + s + "` is not a kind of group");
        return undefined;
      } else {
        failed("unknown switch `" + s + "`");
        return undefined;
      }
      i++;
    }
    if (!more()) {
      failed("`(` is not closed");
      return undefined;
    }
    const colon = cps[i] === 58;
    i++;
    const was = { ...flags };
    const wasDups = dupNames;
    flags = set;
    dupNames = dups;
    if (!colon) return undefined;
    const n = body();
    flags = was;
    dupNames = wasDups;
    return grouped(n);
  };

  // A callout, after `(?C`, as core.tsugi's `.callout` reads one.
  const callout = (): Node | undefined => {
    const c = peek(0);
    if (c === 41 || isDigit(c)) {
      const [n, j] = number(i);
      i = j;
      if (n > 255) {
        failed("a callout number is at most 255");
        return undefined;
      }
      if (!eat(41)) {
        failed("`(?C` and a number end with `)`");
        return undefined;
      }
      return { k: "zero" };
    }
    if (![96, 39, 34, 94, 37, 35, 36, 123].includes(c)) {
      failed("`(?C` is followed by a number, text in delimiters, or `)`");
      return undefined;
    }
    const close = c === 123 ? 125 : c;
    i++;
    while (true) {
      if (!more()) {
        failed("the text of a callout is not closed");
        return undefined;
      }
      const d = cps[i++];
      if (d === close) {
        if (peek(0) !== close) break;
        i++;
      }
    }
    if (!eat(41)) {
      failed("`(?C` and its text end with `)`");
      return undefined;
    }
    return { k: "zero" };
  };

  const sequence = (): Node => {
    const items: Node[] = [];
    let pending: number[] = [];
    let canRepeat = false;
    const flush = () => {
      if (pending.length === 0) return;
      items.push(...units(pending));
      pending = [];
    };
    while (true) {
      skip();
      if (!more()) break;
      const c = cps[i];
      if (c === 124 || c === 41) break;
      const q = quantifier();
      if (q !== undefined) {
        const [low, high] = q;
        if (pending.length > 0) {
          const us = units(pending);
          pending = [];
          const last = us.pop()!;
          items.push(...us, { k: "repeat", x: last, low, high });
        } else if (canRepeat) {
          const last = items.pop()!;
          items.push({ k: "repeat", x: last, low, high });
        } else {
          failed("`" + show(c) + "` follows nothing to repeat");
          break;
        }
        canRepeat = false;
        continue;
      }
      if (c === 92 && peek(1) === 81) {
        i += 2;
        while (more() && !(cps[i] === 92 && peek(1) === 69)) {
          pending.push(cps[i]);
          i++;
        }
        if (more()) i += 2;
        continue;
      }
      if (c === 92) {
        i++;
        const e = escape(false);
        if (typeof e === "number") pending.push(e);
        else if (e === "set") {
          flush();
          items.push({ k: "unit" });
          canRepeat = true;
        } else {
          flush();
          items.push(e);
          canRepeat = repeatable(e);
        }
        continue;
      }
      if (
        c === 91 && i + 7 <= cps.length &&
        (text(i, i + 7) === "[[:<:]]" || text(i, i + 7) === "[[:>:]]")
      ) {
        flush();
        i += 7;
        items.push({ k: "zero" });
        canRepeat = false;
        continue;
      }
      if (c === 40 || c === 91 || c === 46 || c === 94 || c === 36) {
        flush();
        i++;
        canRepeat = true;
        if (c === 40) {
          const g = group();
          if (g !== undefined) {
            items.push(g);
            canRepeat = repeatable(g);
          } else canRepeat = false;
        } else if (c === 91) items.push(klass());
        else if (c === 46) items.push({ k: "unit" });
        else {
          items.push({ k: "zero" });
          canRepeat = false;
        }
        continue;
      }
      pending.push(c);
      i++;
    }
    flush();
    return items.length === 1 ? items[0] : { k: "seq", xs: items };
  };

  function alternation(): Node {
    const alts = [sequence()];
    while (eat(124)) alts.push(sequence());
    return alts.length === 1 ? alts[0] : { k: "alt", xs: alts };
  }

  settings();
  alternation();
  if (more()) failed("`)` closes nothing");
  for (const n of refs) {
    if (n > groups) failed("group " + n + " does not exist");
  }
  for (const n of namedRefs) {
    if (!names.has(n)) failed("there is no group named `" + n + "`");
  }
  return error;
}
