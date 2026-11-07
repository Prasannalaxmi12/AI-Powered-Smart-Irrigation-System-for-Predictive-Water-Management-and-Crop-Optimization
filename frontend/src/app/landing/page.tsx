'use client';

import React from 'react';
import Link from 'next/link';
import { useLanguage } from '../../context/LanguageContext';
import LanguageSwitcher from '../../components/LanguageSwitcher';
import { 
  Sprout, 
  Droplet, 
  Sparkles, 
  Mic, 
  Layers, 
  ShieldCheck, 
  Zap, 
  TrendingUp, 
  ArrowRight, 
  Globe, 
  Smartphone, 
  CheckCircle,
  CloudSun,
  Award,
  ChevronRight
} from 'lucide-react';

const LANDING_CONTENT: Record<string, {
  subtitle: string;
  badge: string;
  heroTitle1: string;
  heroTitleHighlight: string;
  heroTitle2: string;
  heroDesc: string;
  launchDashboard: string;
  quickDemoLogin: string;
  tryVoice: string;
  metricWaterSaved: string;
  metricAccuracy: string;
  metricLanguages: string;
  metricPwa: string;
  sectionTag: string;
  sectionTitle: string;
  sectionSubtitle: string;
  p1Title: string;
  p1Desc: string;
  p1Tag: string;
  p2Title: string;
  p2Desc: string;
  p2Tag: string;
  p3Title: string;
  p3Desc: string;
  p3Tag: string;
  p4Title: string;
  p4Desc: string;
  p4Tag: string;
  caseTag: string;
  caseTitle: string;
  caseDesc: string;
  caseCta: string;
  caseScoreTitle: string;
  caseWaterConserved: string;
  casePowerConserved: string;
  caseRainSavings: string;
  footerSubtitle: string;
}> = {
  kn: {
    subtitle: "ಮುನ್ಸೂಚನಾ ನೀರಿನ ನಿರ್ವಹಣೆ",
    badge: "98.1% ಎಐ ನಿಖರತೆ • ಸರ್ವಂ ಇಂಡಿಕ್ ಧ್ವನಿ • ಗ್ರಾಮೀಣ ಆಫ್‌ಲೈನ್ PWA",
    heroTitle1: "ಮುನ್ಸೂಚನಾ ನೀರಿನ ನಿರ್ವಹಣೆ ಮತ್ತು ಬೆಳೆ ಸುಧಾರಣೆಗಾಗಿ ",
    heroTitleHighlight: "ಎಐ ಸ್ಮಾರ್ಟ್ ನೀರಾವರಿ",
    heroTitle2: "",
    heroDesc: "ಸಣ್ಣ ರೈತರು ನೀರಿನ ಕೊರತೆ ಅಥವಾ ಅತಿಯಾದ ನೀರಿನಿಂದ ಬೆಳೆ ನಷ್ಟ ಅನುಭವಿಸುತ್ತಾರೆ. ಕೃಷಿ ಜಲ್ ಮಣ್ಣಿನ ಸಂವೇದಕಗಳು, ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ ಮತ್ತು FAO-56 ರಾಂಡಮ್ ಫಾರೆಸ್ಟ್ ಎಐ ಬಳಸಿ ಎಲ್ಲಾ 22 ಭಾರತೀಯ ಭಾಷೆಗಳಲ್ಲಿ ನಿಖರ ನೀರಾವರಿ ಸಲಹೆ ಮತ್ತು ಧ್ವನಿ ಮಾರ್ಗದರ್ಶನ ನೀಡುತ್ತದೆ.",
    launchDashboard: "ರೈತ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ತೆರೆಯಿರಿ",
    quickDemoLogin: "ಒಂದು ಕ್ಲಿಕ್ ಡೆಮೊ ಲಾಗಿನ್",
    tryVoice: "ಕೃಷಿ ಮಿತ್ರ ಧ್ವನಿ ಬಳಸಿ",
    metricWaterSaved: "ಹೆಚ್ಚುವರಿ ನೀರು ಉಳಿತಾಯ",
    metricAccuracy: "ಎಐ ನಿರ್ಧಾರ ನಿಖರತೆ",
    metricLanguages: "ಇಂಗ್ಲಿಷ್ + 22 ಭಾರತೀಯ ಭಾಷೆಗಳು",
    metricPwa: "ಗ್ರಾಮೀಣ ಆಫ್‌ಲೈನ್ PWA ಸಿದ್ಧ",
    sectionTag: "ಗ್ರಾಮೀಣ ಭಾರತದ ರೈತರಿಗಾಗಿ ರೂಪಿಸಲಾಗಿದೆ",
    sectionTitle: "ಕೃಷಿ ಜಲ್ ಸಣ್ಣ ರೈತರಿಗೆ ಹೇಗೆ ನೆರವಾಗುತ್ತದೆ?",
    sectionSubtitle: "ಸಂವೇದಕಗಳ ಮಾಹಿತಿ, ಎಐ ಮುನ್ಸೂಚನೆ ಮತ್ತು ಧ್ವನಿ ಆಧಾರಿತ ಪಂಪ್ ನಿಯಂತ್ರಣದ ಸಮಗ್ರ ವ್ಯವಸ್ಥೆ.",
    p1Title: "ಐಒಟಿ ಮಣ್ಣಿನ ಸಂವೇದಕಗಳು",
    p1Desc: "ಹೊಲದ ಬೇರು ಮಟ್ಟದ ಮಣ್ಣಿನ ತೇವಾಂಶ ಮತ್ತು ತಾಪಮಾನವನ್ನು ನಿರಂತರವಾಗಿ ಪರಿಶೀಲಿಸಿ ನಿಖರ ಮಾಹಿತಿ ನೀಡುತ್ತದೆ.",
    p1Tag: "ಸ್ವಯಂಚಾಲಿತ ಮಾಪನ",
    p2Title: "ರಾಂಡಮ್ ಫಾರೆಸ್ಟ್ & ಮಳೆ ರಕ್ಷಣೆ",
    p2Desc: "FAO-56 ಸೂತ್ರಗಳ ಆಧಾರಿತ ಮಾದರಿ. ಮಳೆ ಬರುವ ಮುನ್ಸೂಚನೆಯಿದ್ದರೆ ನೀರಾವರಿಯನ್ನು ಮುಂದೂಡಿ ವಿದ್ಯುತ್ ಮತ್ತು ನೀರು ಉಳಿಸುತ್ತದೆ.",
    p2Tag: "ಮಳೆ ರಕ್ಷಣಾ ಅಲ್ಗಾರಿದಮ್",
    p3Title: "ಸರ್ವಂ ಎಐ ಭಾರತೀಯ ಧ್ವನಿ",
    p3Desc: "ರೈತರು ಕನ್ನಡ, ಹಿಂದಿ ಅಥವಾ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ 'ಹೊಲಕ್ಕೆ ನೀರು ಬೇಕೇ?' ಎಂದು ಧ್ವನಿಯ ಮೂಲಕ ಕೇಳಿ ಸ್ಪಷ್ಟ ಧ್ವನಿ ಉತ್ತರ ಪಡೆಯಬಹುದು.",
    p3Tag: "ಧ್ವನಿ ಸಂವಹನ ಸಿದ್ಧ",
    p4Title: "ಗ್ರಾಮೀಣ ಆಫ್‌ಲೈನ್ PWA",
    p4Desc: "ಆಪ್ ಸ್ಟೋರ್ ಅಗತ್ಯವಿಲ್ಲದೇ ನೇರ ಇನ್‌ಸ್ಟಾಲ್ ಆಗುತ್ತದೆ. 2G/3G ಅಥವಾ ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದಿದ್ದರೂ ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ಕೆಲಸ ಮಾಡುತ್ತದೆ.",
    p4Tag: "ಸುಲಭ ಬಳಕೆ",
    caseTag: "ನೇರ ಪರೀಕ್ಷಿತ ಕೃಷಿ ಉದಾಹರಣೆ",
    caseTitle: "ಮಂಡ್ಯದ ರಮೇಶ್ ಗೌಡರ 8.8 ಎಕರೆ ಕೃಷಿ ಜಮೀನು",
    caseDesc: "4 ವಿಭಿನ್ನ ಹೊಲಗಳು: ಹೈಬ್ರಿಡ್ ಟೊಮ್ಯಾಟೊ, ಭತ್ತ, ಮೆಕ್ಕೆಜೋಳ ಮತ್ತು ಕಬ್ಬು. ಕಳೆದ 14 ದಿನಗಳಲ್ಲಿ 86,327 ಲೀಟರ್ ನೀರು ಮತ್ತು 56.2 kWh ವಿದ್ಯುತ್ ಉಳಿತಾಯವಾಗಿದೆ.",
    caseCta: "ಲೈವ್ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ವೀಕ್ಷಿಸಿ",
    caseScoreTitle: "ಕೃಷಿ ನೀರಾವರಿ ದಕ್ಷತೆ ಅಂಕ",
    caseWaterConserved: "ಒಟ್ಟು ಉಳಿಸಿದ ನೀರು",
    casePowerConserved: "ವಿದ್ಯುತ್ ಉಳಿತಾಯ",
    caseRainSavings: "ಮಳೆ ರಕ್ಷಣೆ ಉಳಿತಾಯ",
    footerSubtitle: "ಮುನ್ಸೂಚನಾ ಕೃಷಿ ನೀರಿನ ನಿರ್ವಹಣಾ ವೇದಿಕೆ"
  },
  hi: {
    subtitle: "सटीक जल प्रबंधन",
    badge: "98.1% एआई निर्णय सटीकता • सर्वम इंडिक वॉइस • ग्रामीण ऑफलाइन PWA",
    heroTitle1: "सटीक जल प्रबंधन और फसल सुधार के लिए ",
    heroTitleHighlight: "एआई-संचालित स्मार्ट सिंचाई",
    heroTitle2: "",
    heroDesc: "छोटे किसान अक्सर अधिक पानी देने या नमी की कमी से फसल खो देते हैं। कृषि जल मृदा सेंसर, मौसम पूर्वानुमान और FAO-56 रैंडम फॉरेस्ट एआई द्वारा सभी 22 अनुसूचित भारतीय भाषाओं में सटीक सिंचाई समय और सर्वम एआई वॉइस सहायता प्रदान करता है।",
    launchDashboard: "किसान डैशबोर्ड शुरू करें",
    quickDemoLogin: "वन-टैप डेमो लॉगिन",
    tryVoice: "कृषि मित्र आवाज़ आज़माएं",
    metricWaterSaved: "पारंपरिक सिंचाई से पानी की बचत",
    metricAccuracy: "एआई निर्णय सटीकता",
    metricLanguages: "अंग्रेजी + 22 अनुसूचित भारतीय भाषाएं",
    metricPwa: "ग्रामीण ऑफलाइन PWA तैयार",
    sectionTag: "ग्रामीण भारत के लिए विशेष रूप से निर्मित",
    sectionTitle: "कृषि जल छोटे किसानों को कैसे सशक्त बनाता है?",
    sectionSubtitle: "सेंसर डेटा, सटीक एआई भविष्यवाणी और वॉयस-सक्षम पंप नियंत्रण का संपूर्ण चक्र।",
    p1Title: "आईओटी मृदा सेंसर डेटा",
    p1Desc: "खेत की जड़ में नमी और मिट्टी के तापमान की स्वचालित रूप से निरंतर निगरानी करता है।",
    p1Tag: "स्वचालित अंशांकन",
    p2Title: "रैंडम फॉरेस्ट और रेन गार्ड",
    p2Desc: "FAO-56 फसल गुणांक पर आधारित। बारिश के पूर्वानुमान पर सिंचाई टालकर पानी और बिजली दोनों बचाता है।",
    p2Tag: "रेन गार्ड एल्गोरिदम",
    p3Title: "सर्वम एआई भारतीय भाषा आवाज़",
    p3Desc: "किसान अपनी स्थानीय भाषा में पूछ सकते हैं 'क्या खेत में पानी चाहिए?' और बोलकर तुरंत सटीक सलाह सुन सकते हैं।",
    p3Tag: "वॉयस-टू-वॉयस तैयार",
    p4Title: "ग्रामीण-अनुकूलित PWA",
    p4Desc: "बिना ऐप स्टोर के सीधे इंस्टॉल होता है। 2G/3G या बिना इंटरनेट के भी सुचारू रूप से काम करता है।",
    p4Tag: "शून्य झंझट स्थापना",
    caseTag: "सत्यापित वास्तविक किसान मामला",
    caseTitle: "मंड्या, कर्नाटक में रमेश गौड़ा का 8.8 एकड़ का खेत",
    caseDesc: "4 विविध फसलें: हाइब्रिड टमाटर, धान, मक्का और गन्ना। पिछले 14 दिनों में प्रणाली ने 86,327 लीटर पानी और 56.2 kWh बिजली बचाई।",
    caseCta: "लाइव डैशबोर्ड देखें",
    caseScoreTitle: "कृषि जल दक्षता स्कोर",
    caseWaterConserved: "कुल पानी की बचत",
    casePowerConserved: "बिजली की बचत",
    caseRainSavings: "रेन गार्ड आर्थिक बचत",
    footerSubtitle: "सटीक कृषि जल प्रबंधन प्रणाली"
  },
  te: {
    subtitle: "ఖచ్చితమైన నీటి నిర్వహణ",
    badge: "98.1% ఏఐ ఖచ్చితత్వం • సర్వమ్ ఇండిక్ వాయిస్ • గ్రామీణ ఆఫ్‌లైన్ PWA",
    heroTitle1: "ఖచ్చితమైన నీటి నిర్వహణ మరియు పంట ఆప్టిమైజేషన్ కోసం ",
    heroTitleHighlight: "ఏఐ-ఆధారిత స్మార్ట్ సాగునీటి వ్యవస్థ",
    heroTitle2: "",
    heroDesc: "చిన్న రైతులు తరచుగా నీరు ఎక్కువవ్వడం లేదా తేమ తగ్గడం వల్ల పంట నష్టపోతున్నారు. కృషి జల్ సాయిల్ సెన్సార్లు, వాతావరణ అంచనా మరియు రాండమ్ ఫారెస్ట్ ఏఐ ద్వారా తెలుగు మరియు 22 భారతీయ భాషలలో ఖచ్చితమైన నీటి సలహాలను అందిస్తుంది.",
    launchDashboard: "రైతు డాష్‌బోర్డ్ తెరవండి",
    quickDemoLogin: "వన్-ట్యాప్ డెమో లాగిన్",
    tryVoice: "కృషి మిత్ర వాయిస్ సహాయం",
    metricWaterSaved: "వరద పారుదల కంటే నీటి ఆదా",
    metricAccuracy: "ఏఐ నిర్ణయ ఖచ్చితత్వం",
    metricLanguages: "ఇంగ్లీష్ + 22 షెడ్యూల్డ్ భారతీయ భాషలు",
    metricPwa: "గ్రామీణ ఆఫ్‌లైన్ PWA సిద్ధం",
    sectionTag: "గ్రామీణ భారతదేశం కోసం రూపొందించబడింది",
    sectionTitle: "కృషి జల్ చిన్న రైతులకు ఎలా సహాయపడుతుంది?",
    sectionSubtitle: "సెన్సార్ డేటా, ప్రిడిక్టివ్ మోడలింగ్ మరియు వాయిస్ పంప్ నియంత్రణల సమగ్ర వ్యవస్థ.",
    p1Title: "ఐఓటీ మట్టి సెన్సార్లు",
    p1Desc: "పొలంలోని వేరు తేమ మరియు నేల ఉష్ణోగ్రతను నిరంతరం ఆటోమేటిక్‌గా పర్యవేక్షిస్తుంది.",
    p1Tag: "ఆటోమేటిక్ కాలిబ్రేషన్",
    p2Title: "రాండమ్ ఫారెస్ట్ & వర్ష రక్షణ",
    p2Desc: "వర్ష సూచన ఉన్నప్పుడు సాగునీటిని వాయిదా వేసి నీటిని, విద్యుత్తును సమర్థవంతంగా ఆదా చేస్తుంది.",
    p2Tag: "రెయిన్ గార్డ్ అల్గారిథమ్",
    p3Title: "సర్వమ్ ఏఐ దేశీయ వాయిస్",
    p3Desc: "రైతులు తమ సొంత భాషలోనే 'ఈ రోజు పొలానికి నీరు పెట్టాలా?' అని అడిగి ఆడియో సమాధానాలు వినవచ్చు.",
    p3Tag: "స్పీచ్-టు-స్పీచ్ సిద్ధం",
    p4Title: "రూరల్-ఆప్టిమైజ్డ్ PWA",
    p4Desc: "యాప్ స్టోర్ అవసరం లేకుండా సులభంగా ఇన్‌స్టాల్ అవుతుంది మరియు ఇంటర్నెట్ లేకపోయినా పనిచేస్తుంది.",
    p4Tag: "సులభ వినియోగం",
    caseTag: "ప్రత్యక్ష ధృవీకరించబడిన ఫీల్డ్ కేస్",
    caseTitle: "మండ్యలోని రమేష్ గౌడ 8.8 ఎకరాల వ్యవసాయ క్షేత్రం",
    caseDesc: "4 పంట పొలాలు: టమోటా, వరి, మొక్కజొన్న మరియు చెరకు. గత 14 రోజుల్లో 86,327 లీటర్ల నీరు మరియు 56.2 kWh విద్యుత్ ఆదా చేయబడింది.",
    caseCta: "లైవ్ డాష్‌బోర్డ్ అన్వేషించండి",
    caseScoreTitle: "వ్యవసాయ నీటి సామర్థ్య స్కోరు",
    caseWaterConserved: "మొత్తం ఆదా చేసిన నీరు",
    casePowerConserved: "విద్యుత్ ఆదా",
    caseRainSavings: "వర్ష రక్షణ ఆదా",
    footerSubtitle: "ఖచ్చితమైన వ్యవసాయ నీటి నిర్వహణ వేదిక"
  },
  ta: {
    subtitle: "துல்லியமான நீர் மேலாண்மை",
    badge: "98.1% AI துல்லியம் • சர்வம் இண்டிக் குரல் • குறைந்த அலைவரிசை PWA",
    heroTitle1: "துல்லியமான நீர் மேலாண்மை மற்றும் பயிர் மேம்பாட்டிற்கான ",
    heroTitleHighlight: "AI ஸ்மார்ட் பாசனம்",
    heroTitle2: "",
    heroDesc: "சிறு விவசாயிகள் நீர்ப்பற்றாக்குறை அல்லது அதிக பாசனத்தால் பயிர் இழப்பை சந்திக்கின்றனர். கிருஷி ஜல் மண் சென்சார்கள் மற்றும் AI மூலம் 22 இந்திய மொழிகளில் துல்லியமான பாசன ஆலோசனையை குரல் வழியே வழங்குகிறது.",
    launchDashboard: "விவசாயி டாஷ்போர்டைத் திறக்கவும்",
    quickDemoLogin: "ஒரே தட்டலில் டெமோ உள்நுழைவு",
    tryVoice: "கிருஷி மித்ரா குரல் உதவி",
    metricWaterSaved: "வெள்ளப் பாசனத்தை விட நீர் சேமிப்பு",
    metricAccuracy: "AI முடிவு துல்லியம்",
    metricLanguages: "ஆங்கிலம் + 22 இந்திய மொழிகள்",
    metricPwa: "கிராமப்புற ஆஃப்லைன் PWA தயார்",
    sectionTag: "கிராமப்புற இந்தியாவிற்காக உருவாக்கப்பட்டது",
    sectionTitle: "கிருஷி ஜல் விவசாயிகளுக்கு எவ்வாறு உதவுகிறது?",
    sectionSubtitle: "சென்சார் தரவு, துல்லியமான கணிப்பு மற்றும் குரல் வழி பம்ப் கட்டுப்பாட்டின் முழுமையான தீர்வு.",
    p1Title: "IoT மண் சென்சார் தரவு",
    p1Desc: "பயிர் வேர் மண்டல ஈரப்பதம் மற்றும் வெப்பநிலையை தொடர்ந்து தானாக கண்காணிக்கிறது.",
    p1Tag: "தானியங்கி அளவுத்திருத்தம்",
    p2Title: "ரேண்டம் ஃபாரஸ்ட் & மழை பாதுகாப்பு",
    p2Desc: "மழை முன்னறிவிப்பு இருக்கும்போது பாசனத்தை ஒத்திவைத்து நீர் மற்றும் மின்சாரத்தை சேமிக்கிறது.",
    p2Tag: "மழை பாதுகாப்பு அல்காரிதம்",
    p3Title: "சர்வம் AI இந்திய குரல்",
    p3Desc: "விவசாயிகள் தங்கள் தாய்மொழியில் 'பயிருக்கு தண்ணீர் பாய்ச்ச வேண்டுமா?' என்று கேட்டு குரல் பதில் பெறலாம்.",
    p3Tag: "குரல் உரையாடல் தயார்",
    p4Title: "கிராமப்புற ஆஃப்லைன் PWA",
    p4Desc: "ஆப் ஸ்டோர் இன்றி எளிதாக நிறுவி, இணையம் இல்லாதபோதும் தடையின்றி பயன்படுத்தலாம்.",
    p4Tag: "எளிதான பயன்பாடு",
    caseTag: "நிரூபிக்கப்பட்ட நேரடி கள ஆய்வு",
    caseTitle: "மண்டியாவில் ரமேஷ் கவுடாவின் 8.8 ஏக்கர் பண்ணை",
    caseDesc: "4 பயிர்கள்: தக்காளி, நெல், மக்காச்சோளம் மற்றும் கரும்பு. கடந்த 14 நாட்களில் 86,327 லிட்டர் தண்ணீரும் 56.2 kWh மின்சாரமும் சேமிக்கப்பட்டுள்ளது.",
    caseCta: "நேரடி டாஷ்போர்டை ஆராயுங்கள்",
    caseScoreTitle: "பாசன திறன் மதிப்பீடு",
    caseWaterConserved: "மொத்த நீர் சேமிப்பு",
    casePowerConserved: "மின்சார சேமிப்பு",
    caseRainSavings: "மழை பாதுகாப்பு சேமிப்பு",
    footerSubtitle: "துல்லியமான விவசாய நீர் மேலாண்மை தளம்"
  },
  en: {
    subtitle: "Predictive Water Management",
    badge: "98.1% ML Trigger Precision • Sarvam Indic Voice • Low-Bandwidth PWA",
    heroTitle1: "AI-Powered Smart Irrigation for ",
    heroTitleHighlight: "Predictive Water Management",
    heroTitle2: " & Crop Optimization",
    heroDesc: "Smallholder farmers consistently lose crop yield to water stress or over-watering. Krishi Jal combines in-field soil sensors, agro-weather forecasts, and FAO-56 Penman-Monteith Random Forest AI to recommend precise irrigation runtimes in English and all 22 scheduled Indian languages with Sarvam AI voice assistance.",
    launchDashboard: "Launch Farmer Dashboard",
    quickDemoLogin: "One-Tap Demo Login",
    tryVoice: "Try Krishi Mitra Voice",
    metricWaterSaved: "Water Conserved vs Flood",
    metricAccuracy: "ML Decision Accuracy",
    metricLanguages: "English + 22 Scheduled Indic",
    metricPwa: "Rural Offline PWA Ready",
    sectionTag: "Engineered for Rural India",
    sectionTitle: "How Krishi Jal Empowers Smallholder Farmers",
    sectionSubtitle: "A complete loop from sensor telemetry and predictive modeling to voice-activated pump control.",
    p1Title: "IoT Sensor Ingestion",
    p1Desc: "Continuously monitors in-field root-zone soil moisture and soil temperatures with automated data cleaning and outlier rejection.",
    p1Tag: "Automatic Calibration",
    p2Title: "Random Forest & Rain Guard",
    p2Desc: "Trained on FAO-56 Penman-Monteith crop coefficients. Postpones watering when rain is forecast to prevent waterlogging and save electricity.",
    p2Tag: "Rainfall Guard Algorithm",
    p3Title: "Sarvam AI Indic Voice",
    p3Desc: "Enables farmers to ask 'Does my field need water?' in Kannada, Hindi, Telugu, or English, speaking back actionable recommendations aloud.",
    p3Tag: "Speech-to-Speech Ready",
    p4Title: "Rural-Optimized PWA",
    p4Desc: "Installs without Google Play Store approval. Operates seamlessly offline on low-end Android smartphones under 2G/3G connectivity.",
    p4Tag: "Zero-Install Friction",
    caseTag: "Live Verified Demo Case",
    caseTitle: "Ramesh Gowda's 8.8-Acre Farm in Mandya, Karnataka",
    caseDesc: "Managing 4 diverse fields: Hybrid Tomato, BR-2655 Paddy (Alternate Wetting and Drying), African Tall Maize, and Co-86032 Sugarcane. Over the past 14 days, the AI system saved 86,327 Liters of water and 56.2 kWh of pumping electricity.",
    caseCta: "Explore Live Dashboard",
    caseScoreTitle: "Agronomic Efficiency Score",
    caseWaterConserved: "Total Water Conserved",
    casePowerConserved: "Power Conserved",
    caseRainSavings: "Rain Guard Savings",
    footerSubtitle: "Predictive Agricultural Water Management"
  }
};

export default function LandingPage() {
  const { language, t } = useLanguage();

  // Resolve landing copy: direct language -> Hindi fallback -> English
  const c = LANDING_CONTENT[language] || LANDING_CONTENT['hi'] || LANDING_CONTENT['en'];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col selection:bg-emerald-200">
      {/* Top Marketing Header */}
      <header className="sticky top-0 z-40 bg-agri-950/95 backdrop-blur-md border-b border-agri-800 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 sm:h-20 flex items-center justify-between">
          <Link href="/" className="flex items-center space-x-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-500 to-agri-700 flex items-center justify-center shadow-lg border border-emerald-400/30">
              <Sprout className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="text-xl sm:text-2xl font-black tracking-tight text-white">
                {t('appName')}
              </span>
              <span className="text-[10px] text-emerald-400 block font-semibold">
                {c.subtitle}
              </span>
            </div>
          </Link>

          <div className="flex items-center space-x-2 sm:space-x-4">
            <LanguageSwitcher />

            <Link
              href="/login"
              className="bg-white/10 hover:bg-white/20 text-white px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold border border-white/20 transition-all"
            >
              {t('signIn')}
            </Link>

            <Link
              href="/"
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs sm:text-sm font-black shadow-md hover:shadow-lg transition-all flex items-center space-x-1.5"
            >
              <span>{t('navDashboard')}</span>
              <ArrowRight className="w-4 h-4 rtl:rotate-180" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-agri-950 via-agri-900 to-slate-900 text-white pt-12 pb-20 px-4 sm:px-6 lg:px-8">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-5xl mx-auto text-center space-y-6 relative z-10">
          <div className="inline-flex items-center space-x-2 bg-emerald-500/15 border border-emerald-400/30 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold text-emerald-300">
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span>{c.badge}</span>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-tight sm:leading-none text-white">
            {c.heroTitle1}
            <span className="text-emerald-400">{c.heroTitleHighlight}</span>
            {c.heroTitle2}
          </h1>

          <p className="max-w-3xl mx-auto text-sm sm:text-lg text-agri-200/90 leading-relaxed font-normal">
            {c.heroDesc}
          </p>

          {/* Action CTAs */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4">
            <Link
              href="/"
              className="w-full sm:w-auto bg-gradient-to-r from-emerald-500 to-agri-600 hover:from-emerald-400 hover:to-agri-500 text-white px-8 py-4 rounded-2xl text-base font-black shadow-xl hover:shadow-2xl transition-all transform hover:-translate-y-0.5 flex items-center justify-center space-x-2"
            >
              <span>{c.launchDashboard}</span>
              <ArrowRight className="w-5 h-5 rtl:rotate-180" />
            </Link>

            <Link
              href="/login"
              className="w-full sm:w-auto bg-white/10 hover:bg-white/20 text-white px-6 py-4 rounded-2xl text-base font-bold border border-white/20 transition-all flex items-center justify-center space-x-2"
            >
              <Smartphone className="w-5 h-5 text-emerald-300" />
              <span>{c.quickDemoLogin}</span>
            </Link>

            <Link
              href="/voice"
              className="w-full sm:w-auto bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 px-6 py-4 rounded-2xl text-base font-bold border border-amber-400/40 transition-all flex items-center justify-center space-x-2"
            >
              <Mic className="w-5 h-5 text-amber-400" />
              <span>{c.tryVoice}</span>
            </Link>
          </div>

          {/* Quick Metrics Banner */}
          <div className="pt-10 grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-4xl mx-auto text-left rtl:text-right">
            <div className="bg-white/5 border border-white/10 p-4 rounded-2xl backdrop-blur-xs">
              <span className="text-2xl sm:text-3xl font-black text-emerald-400 block">34.6%</span>
              <span className="text-xs text-agri-200">{c.metricWaterSaved}</span>
            </div>
            <div className="bg-white/5 border border-white/10 p-4 rounded-2xl backdrop-blur-xs">
              <span className="text-2xl sm:text-3xl font-black text-amber-400 block">98.1%</span>
              <span className="text-xs text-agri-200">{c.metricAccuracy}</span>
            </div>
            <div className="bg-white/5 border border-white/10 p-4 rounded-2xl backdrop-blur-xs">
              <span className="text-2xl sm:text-3xl font-black text-sky-400 block">23 Langs</span>
              <span className="text-xs text-agri-200">{c.metricLanguages}</span>
            </div>
            <div className="bg-white/5 border border-white/10 p-4 rounded-2xl backdrop-blur-xs">
              <span className="text-2xl sm:text-3xl font-black text-purple-400 block">100%</span>
              <span className="text-xs text-agri-200">{c.metricPwa}</span>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Feature Pillars */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-12">
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <span className="text-xs font-bold uppercase tracking-wider text-agri-700 bg-agri-100 px-3 py-1 rounded-full">
            {c.sectionTag}
          </span>
          <h2 className="text-2xl sm:text-4xl font-black text-slate-900 tracking-tight">
            {c.sectionTitle}
          </h2>
          <p className="text-sm sm:text-base text-slate-600">
            {c.sectionSubtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* Pillar 1 */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs hover:border-agri-300 hover:shadow-md transition-all space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
              <Droplet className="w-6 h-6 text-emerald-600" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">{c.p1Title}</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {c.p1Desc}
            </p>
            <div className="text-xs text-emerald-700 font-bold flex items-center pt-2">
              <span>{c.p1Tag}</span>
              <ChevronRight className="w-4 h-4 ml-1 rtl:rotate-180" />
            </div>
          </div>

          {/* Pillar 2 */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs hover:border-agri-300 hover:shadow-md transition-all space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
              <Sparkles className="w-6 h-6 text-amber-600" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">{c.p2Title}</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {c.p2Desc}
            </p>
            <div className="text-xs text-amber-700 font-bold flex items-center pt-2">
              <span>{c.p2Tag}</span>
              <ChevronRight className="w-4 h-4 ml-1 rtl:rotate-180" />
            </div>
          </div>

          {/* Pillar 3 */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs hover:border-agri-300 hover:shadow-md transition-all space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-sky-100 text-sky-800 flex items-center justify-center font-bold">
              <Mic className="w-6 h-6 text-sky-600" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">{c.p3Title}</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {c.p3Desc}
            </p>
            <div className="text-xs text-sky-700 font-bold flex items-center pt-2">
              <span>{c.p3Tag}</span>
              <ChevronRight className="w-4 h-4 ml-1 rtl:rotate-180" />
            </div>
          </div>

          {/* Pillar 4 */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs hover:border-agri-300 hover:shadow-md transition-all space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-purple-100 text-purple-800 flex items-center justify-center font-bold">
              <Smartphone className="w-6 h-6 text-purple-600" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">{c.p4Title}</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {c.p4Desc}
            </p>
            <div className="text-xs text-purple-700 font-bold flex items-center pt-2">
              <span>{c.p4Tag}</span>
              <ChevronRight className="w-4 h-4 ml-1 rtl:rotate-180" />
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Demonstration Section */}
      <section className="bg-gradient-to-br from-agri-900 to-agri-950 text-white py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="space-y-4 max-w-xl">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 bg-emerald-950/80 px-3 py-1 rounded-full border border-emerald-500/30">
              {c.caseTag}
            </span>
            <h2 className="text-2xl sm:text-4xl font-black text-white">
              {c.caseTitle}
            </h2>
            <p className="text-xs sm:text-sm text-agri-200 leading-relaxed font-normal">
              {c.caseDesc}
            </p>
            <div className="pt-2">
              <Link
                href="/"
                className="bg-emerald-500 hover:bg-emerald-600 text-white px-6 py-3 rounded-xl text-sm font-bold shadow-lg inline-flex items-center space-x-2"
              >
                <span>{c.caseCta}</span>
                <ArrowRight className="w-4 h-4 rtl:rotate-180" />
              </Link>
            </div>
          </div>

          <div className="bg-white/10 p-6 rounded-3xl border border-white/20 backdrop-blur-md w-full max-w-sm space-y-4">
            <h4 className="text-sm font-bold text-white flex items-center">
              <Award className="w-5 h-5 text-amber-400 mr-2" />
              {c.caseScoreTitle}
            </h4>
            <div className="text-4xl font-black text-emerald-400">
              94 <span className="text-lg text-agri-200 font-normal">/ 100</span>
            </div>
            <div className="space-y-2 text-xs text-agri-100">
              <div className="flex justify-between py-1 border-b border-white/10">
                <span>{c.caseWaterConserved}</span>
                <strong className="text-white">86,327 L</strong>
              </div>
              <div className="flex justify-between py-1 border-b border-white/10">
                <span>{c.casePowerConserved}</span>
                <strong className="text-white">56.2 kWh</strong>
              </div>
              <div className="flex justify-between py-1">
                <span>{c.caseRainSavings}</span>
                <strong className="text-white">₹890.00</strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-900 text-slate-400 py-10 px-4 sm:px-6 lg:px-8 border-t border-slate-800 text-xs">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center space-x-2">
            <Sprout className="w-5 h-5 text-emerald-500" />
            <span className="text-white font-bold text-sm">{t('appName')}</span>
            <span>• {c.footerSubtitle}</span>
          </div>

          <div className="flex items-center space-x-4">
            <Link href="/" className="hover:text-white">{t('navDashboard')}</Link>
            <Link href="/weather" className="hover:text-white">{t('navWeather')}</Link>
            <Link href="/schedule" className="hover:text-white">{t('navSchedule')}</Link>
            <Link href="/voice" className="hover:text-white">{t('navVoice')}</Link>
            <Link href="/about" className="hover:text-white">{t('navAbout')}</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
