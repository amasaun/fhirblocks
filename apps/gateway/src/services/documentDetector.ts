import logger from '../utils/logger';

export enum DocumentType {
  LAB_REPORT = 'lab_report',
  PRESCRIPTION = 'prescription',
  DISCHARGE_SUMMARY = 'discharge_summary',
  IMAGING_REPORT = 'imaging_report',
  CLINICAL_NOTE = 'clinical_note',
  INSURANCE_CARD = 'insurance_card',
  IMMUNIZATION_RECORD = 'immunization_record',
  REFERRAL = 'referral',
  UNKNOWN = 'unknown'
}

interface DocumentPattern {
  type: DocumentType;
  patterns: RegExp[];
  keywords: string[];
  confidence: number;
}

/**
 * Detect the type of medical document based on content analysis
 */
export function detectDocumentType(text: string, fileName?: string): DocumentType {
  logger.info('Detecting document type', { 
    textLength: text.length, 
    fileName 
  });

  const lowerText = text.toLowerCase();
  const lowerFileName = fileName?.toLowerCase() || '';

  // Define patterns for each document type
  const documentPatterns: DocumentPattern[] = [
    {
      type: DocumentType.LAB_REPORT,
      patterns: [
        /laboratory report/i,
        /lab results/i,
        /test results/i,
        /(?:hemoglobin|hematocrit|wbc|rbc|platelet)\s*:?\s*\d+/i,
        /(?:glucose|cholesterol|triglycerides|hdl|ldl)\s*:?\s*\d+/i,
        /reference range/i,
        /specimen collection/i
      ],
      keywords: ['laboratory', 'lab', 'specimen', 'blood test', 'urine test', 'culture', 'panel'],
      confidence: 0
    },
    {
      type: DocumentType.PRESCRIPTION,
      patterns: [
        /prescription/i,
        /rx:/i,
        /sig:/i,
        /dispense:/i,
        /refills?:/i,
        /take\s+\d+\s+(?:tablet|capsule|pill)/i,
        /(?:bid|tid|qid|prn|po|im|iv)/i,
        /pharmacy/i
      ],
      keywords: ['prescription', 'medication', 'drug', 'dose', 'pharmacy', 'refill', 'dispense'],
      confidence: 0
    },
    {
      type: DocumentType.DISCHARGE_SUMMARY,
      patterns: [
        /discharge summary/i,
        /discharge instructions/i,
        /hospital course/i,
        /admission date/i,
        /discharge date/i,
        /discharge diagnosis/i,
        /follow[\s-]?up/i,
        /condition at discharge/i
      ],
      keywords: ['discharge', 'admission', 'hospital', 'inpatient', 'hospitalization'],
      confidence: 0
    },
    {
      type: DocumentType.IMAGING_REPORT,
      patterns: [
        /(?:radiology|imaging) report/i,
        /(?:x-ray|xray|ct scan|mri|ultrasound|echo|mammogram)/i,
        /impression:/i,
        /findings?:/i,
        /technique:/i,
        /comparison:/i,
        /clinical indication/i,
        /radiologist/i
      ],
      keywords: ['radiology', 'imaging', 'x-ray', 'ct', 'mri', 'ultrasound', 'scan', 'radiologist'],
      confidence: 0
    },
    {
      type: DocumentType.CLINICAL_NOTE,
      patterns: [
        /progress note/i,
        /clinical note/i,
        /office visit/i,
        /chief complaint/i,
        /history of present illness/i,
        /review of systems/i,
        /physical exam/i,
        /assessment and plan/i,
        /soap note/i
      ],
      keywords: ['note', 'visit', 'encounter', 'consultation', 'exam', 'assessment', 'plan'],
      confidence: 0
    },
    {
      type: DocumentType.INSURANCE_CARD,
      patterns: [
        /insurance/i,
        /member id/i,
        /group number/i,
        /subscriber/i,
        /coverage/i,
        /copay/i,
        /deductible/i,
        /policy number/i,
        /insurance company/i
      ],
      keywords: ['insurance', 'coverage', 'member', 'subscriber', 'policy', 'benefits'],
      confidence: 0
    },
    {
      type: DocumentType.IMMUNIZATION_RECORD,
      patterns: [
        /immunization record/i,
        /vaccination record/i,
        /vaccine/i,
        /(?:covid|influenza|mmr|tdap|hepatitis|polio)/i,
        /dose\s+\d+\s+of\s+\d+/i,
        /vaccination date/i
      ],
      keywords: ['immunization', 'vaccination', 'vaccine', 'shot', 'injection'],
      confidence: 0
    },
    {
      type: DocumentType.REFERRAL,
      patterns: [
        /referral/i,
        /referring physician/i,
        /referred to/i,
        /reason for referral/i,
        /consultation request/i,
        /please evaluate/i
      ],
      keywords: ['referral', 'refer', 'consultation', 'specialist'],
      confidence: 0
    }
  ];

  // Calculate confidence scores for each document type
  for (const docPattern of documentPatterns) {
    let score = 0;
    
    // Check patterns in text
    for (const pattern of docPattern.patterns) {
      if (pattern.test(text)) {
        score += 10;
      }
    }
    
    // Check keywords in text
    for (const keyword of docPattern.keywords) {
      if (lowerText.includes(keyword)) {
        score += 5;
      }
    }
    
    // Check filename for hints
    for (const keyword of docPattern.keywords) {
      if (lowerFileName.includes(keyword)) {
        score += 15;
      }
    }
    
    docPattern.confidence = score;
  }

  // Sort by confidence and return the highest scoring type
  documentPatterns.sort((a, b) => b.confidence - a.confidence);
  
  const bestMatch = documentPatterns[0];
  const threshold = 20; // Minimum confidence threshold

  if (bestMatch.confidence >= threshold) {
    logger.info('Document type detected', { 
      type: bestMatch.type, 
      confidence: bestMatch.confidence 
    });
    return bestMatch.type;
  }

  logger.info('Could not determine document type with confidence', { 
    bestMatch: bestMatch.type,
    confidence: bestMatch.confidence 
  });
  
  return DocumentType.UNKNOWN;
}

/**
 * Extract structured data based on document type
 */
export function extractStructuredData(text: string, documentType: DocumentType): any {
  switch (documentType) {
    case DocumentType.LAB_REPORT:
      return extractLabData(text);
    case DocumentType.PRESCRIPTION:
      return extractPrescriptionData(text);
    case DocumentType.DISCHARGE_SUMMARY:
      return extractDischargeSummaryData(text);
    case DocumentType.IMAGING_REPORT:
      return extractImagingData(text);
    case DocumentType.INSURANCE_CARD:
      return extractInsuranceData(text);
    default:
      return {};
  }
}

function extractLabData(text: string): any {
  const data: any = {
    tests: [],
    collectionDate: null,
    reportDate: null
  };

  // Extract test results with values and units
  const testPatterns = [
    /([A-Za-z\s]+):\s*(\d+\.?\d*)\s*([A-Za-z/%]+)?(?:\s*\(.*?\))?/g,
    /([A-Za-z\s]+)\s+(\d+\.?\d*)\s*([A-Za-z/%]+)?(?:\s+[LHN])?/g
  ];

  for (const pattern of testPatterns) {
    const matches = text.matchAll(pattern);
    for (const match of matches) {
      if (match[1] && match[2]) {
        data.tests.push({
          name: match[1].trim(),
          value: match[2],
          unit: match[3]?.trim()
        });
      }
    }
  }

  // Extract dates
  const datePattern = /(?:collection|collected|drawn|report date)[:\s]+([0-9]{1,2}[/-][0-9]{1,2}[/-][0-9]{2,4})/gi;
  const dateMatches = text.matchAll(datePattern);
  for (const match of dateMatches) {
    if (match[0].toLowerCase().includes('collection')) {
      data.collectionDate = match[1];
    } else {
      data.reportDate = match[1];
    }
  }

  return data;
}

function extractPrescriptionData(text: string): any {
  const data: any = {
    medications: [],
    prescriber: null,
    pharmacy: null,
    date: null
  };

  // Extract medication details
  const medPattern = /(?:rx|medication)[:\s]+([^\n]+)(?:\n(?:sig|directions)[:\s]+([^\n]+))?(?:\n(?:quantity|qty)[:\s]+([^\n]+))?(?:\n(?:refills?)[:\s]+([^\n]+))?/gi;
  const medMatches = text.matchAll(medPattern);
  
  for (const match of medMatches) {
    data.medications.push({
      name: match[1]?.trim(),
      directions: match[2]?.trim(),
      quantity: match[3]?.trim(),
      refills: match[4]?.trim()
    });
  }

  // Extract prescriber
  const prescriberPattern = /(?:prescribed by|prescriber|doctor|dr\.?)[:\s]+([^\n]+)/i;
  const prescriberMatch = prescriberPattern.exec(text);
  if (prescriberMatch) {
    data.prescriber = prescriberMatch[1].trim();
  }

  return data;
}

function extractDischargeSummaryData(text: string): any {
  const data: any = {
    admissionDate: null,
    dischargeDate: null,
    diagnoses: [],
    medications: [],
    followUp: []
  };

  // Extract dates
  const admissionPattern = /admission date[:\s]+([0-9]{1,2}[/-][0-9]{1,2}[/-][0-9]{2,4})/i;
  const admissionMatch = admissionPattern.exec(text);
  if (admissionMatch) {
    data.admissionDate = admissionMatch[1];
  }

  const dischargePattern = /discharge date[:\s]+([0-9]{1,2}[/-][0-9]{1,2}[/-][0-9]{2,4})/i;
  const dischargeMatch = dischargePattern.exec(text);
  if (dischargeMatch) {
    data.dischargeDate = dischargeMatch[1];
  }

  // Extract diagnoses
  const diagnosisPattern = /(?:discharge diagnos[ie]s|final diagnos[ie]s)[:\s]+([^\n]+(?:\n(?!\n)[^\n]+)*)/i;
  const diagnosisMatch = diagnosisPattern.exec(text);
  if (diagnosisMatch) {
    data.diagnoses = diagnosisMatch[1].split(/\n|;|,/).map(d => d.trim()).filter(d => d);
  }

  // Extract follow-up instructions
  const followUpPattern = /follow[\s-]?up[:\s]+([^\n]+(?:\n(?!\n)[^\n]+)*)/i;
  const followUpMatch = followUpPattern.exec(text);
  if (followUpMatch) {
    data.followUp = followUpMatch[1].split(/\n|;/).map(f => f.trim()).filter(f => f);
  }

  return data;
}

function extractImagingData(text: string): any {
  const data: any = {
    studyType: null,
    studyDate: null,
    findings: null,
    impression: null,
    technique: null
  };

  // Extract study type
  const studyTypes = ['x-ray', 'xray', 'ct scan', 'ct', 'mri', 'ultrasound', 'echo', 'mammogram', 'pet scan'];
  for (const studyType of studyTypes) {
    if (text.toLowerCase().includes(studyType)) {
      data.studyType = studyType.toUpperCase().replace('XRAY', 'X-RAY');
      break;
    }
  }

  // Extract findings
  const findingsPattern = /findings?[:\s]+([^\n]+(?:\n(?!\n)[^\n]+)*)/i;
  const findingsMatch = findingsPattern.exec(text);
  if (findingsMatch) {
    data.findings = findingsMatch[1].trim();
  }

  // Extract impression
  const impressionPattern = /(?:impression|conclusion)[:\s]+([^\n]+(?:\n(?!\n)[^\n]+)*)/i;
  const impressionMatch = impressionPattern.exec(text);
  if (impressionMatch) {
    data.impression = impressionMatch[1].trim();
  }

  // Extract technique
  const techniquePattern = /technique[:\s]+([^\n]+(?:\n(?!\n)[^\n]+)*)/i;
  const techniqueMatch = techniquePattern.exec(text);
  if (techniqueMatch) {
    data.technique = techniqueMatch[1].trim();
  }

  return data;
}

function extractInsuranceData(text: string): any {
  const data: any = {
    insuranceCompany: null,
    memberId: null,
    groupNumber: null,
    subscriberName: null,
    effectiveDate: null
  };

  // Extract insurance company
  const companyPattern = /(?:insurance company|insurer|carrier)[:\s]+([^\n]+)/i;
  const companyMatch = companyPattern.exec(text);
  if (companyMatch) {
    data.insuranceCompany = companyMatch[1].trim();
  }

  // Extract member ID
  const memberIdPattern = /(?:member id|id number|subscriber id)[:\s]+([A-Z0-9]+)/i;
  const memberMatch = memberIdPattern.exec(text);
  if (memberMatch) {
    data.memberId = memberMatch[1].trim();
  }

  // Extract group number
  const groupPattern = /(?:group number|group #)[:\s]+([A-Z0-9]+)/i;
  const groupMatch = groupPattern.exec(text);
  if (groupMatch) {
    data.groupNumber = groupMatch[1].trim();
  }

  // Extract subscriber name
  const subscriberPattern = /(?:subscriber|member name)[:\s]+([^\n]+)/i;
  const subscriberMatch = subscriberPattern.exec(text);
  if (subscriberMatch) {
    data.subscriberName = subscriberMatch[1].trim();
  }

  return data;
}