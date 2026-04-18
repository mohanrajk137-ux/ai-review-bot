/**
 * reviewEngine.js
 * Core document analysis logic for AI Review Bot.
 * Uses rule-based NLP heuristics to simulate AI review.
 */

// ─── Helper Utilities ─────────────────────────────────────────────────────────

/** Count words in a string */
function wordCount(text) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Count sentences */
function sentenceCount(text) {
  return text.split(/[.!?]+/).filter(s => s.trim().length > 2).length;
}

/** Check if text contains a keyword (case-insensitive) */
function hasKeyword(text, keywords) {
  const lower = text.toLowerCase();
  return keywords.some(k => lower.includes(k.toLowerCase()));
}

/** Extract likely title from first line */
function extractTitle(text, providedTitle) {
  if (providedTitle && providedTitle.trim()) return providedTitle.trim();
  const firstLine = text.split('\n')[0].trim();
  return firstLine.length < 120 ? firstLine : firstLine.substring(0, 80) + '...';
}

/** Score 0-100 based on multiple checks */
function score(checks) {
  const passed = checks.filter(Boolean).length;
  return Math.round((passed / checks.length) * 100);
}

/** Get emoji for score */
function scoreEmoji(s) {
  if (s >= 80) return '🟢';
  if (s >= 55) return '🟡';
  return '🔴';
}

// ─── Section Detectors ────────────────────────────────────────────────────────

function hasIntroduction(text) {
  return hasKeyword(text, ['introduction', 'overview', 'background', 'about', 'purpose', 'this document', 'this report', 'this project', 'aim', 'objective']);
}

function hasConclusion(text) {
  return hasKeyword(text, ['conclusion', 'summary', 'in summary', 'to summarize', 'finally', 'overall', 'in conclusion', 'closing', 'result', 'findings']);
}

function hasMainContent(text) {
  const wc = wordCount(text);
  return wc > 100;
}

function hasHeadings(text) {
  // Lines that are short, possibly uppercase, or followed by newline
  const lines = text.split('\n');
  const headingLike = lines.filter(l => {
    const trimmed = l.trim();
    return (
      (trimmed.length > 3 && trimmed.length < 80) &&
      (trimmed === trimmed.toUpperCase() ||
       /^#+\s/.test(trimmed) ||
       /^\d+\.\s[A-Z]/.test(trimmed) ||
       /^[A-Z][^.!?]*:$/.test(trimmed))
    );
  });
  return headingLike.length >= 1;
}

function hasBulletPoints(text) {
  return /^[\s]*[-*•]\s/m.test(text) || /^\s*\d+\.\s/m.test(text);
}

function hasCode(text) {
  return /```[\s\S]*?```/.test(text) ||
         /`[^`]+`/.test(text) ||
         /function\s*\(|def\s+\w+|class\s+\w+|import\s+\w+|const\s+\w+|var\s+\w+/.test(text);
}

function detectLanguage(text) {
  if (/def\s+\w+\(|import\s+\w+|print\(/.test(text)) return 'Python';
  if (/function\s*\(|const\s+|let\s+|var\s+|=>/.test(text)) return 'JavaScript';
  if (/public\s+class|System\.out\.print/.test(text)) return 'Java';
  if (/#include|int\s+main\(/.test(text)) return 'C/C++';
  return null;
}

function hasExamples(text) {
  return hasKeyword(text, ['example', 'for instance', 'e.g.', 'such as', 'illustration', 'demo', 'sample']);
}

// Grammar / quality signals
function hasPassiveVoice(text) {
  return (text.match(/\b(is|are|was|were|be|been|being)\s+\w+ed\b/gi) || []).length > 3;
}

function hasRepetition(text) {
  const words = text.toLowerCase().split(/\s+/);
  const freq = {};
  words.forEach(w => { if (w.length > 5) freq[w] = (freq[w] || 0) + 1; });
  return Object.values(freq).some(v => v > 5);
}

function avgSentenceLength(text) {
  const wc = wordCount(text);
  const sc = sentenceCount(text);
  return sc > 0 ? wc / sc : 0;
}

// ─── Main Analysis Function ───────────────────────────────────────────────────

async function analyzeDocument(text, providedTitle) {
  const wc = wordCount(text);
  const sc = sentenceCount(text);
  const avgSentLen = avgSentenceLength(text);
  const lines = text.split('\n').filter(l => l.trim());
  const hasCode_ = hasCode(text);
  const lang = detectLanguage(text);

  // ── i) Understanding ──────────────────────────────────────────────────────
  const title = extractTitle(text, providedTitle);

  // Detect objective
  let objective = 'Not explicitly stated';
  if (hasKeyword(text, ['aim', 'objective', 'goal', 'purpose', 'intend', 'this document'])) {
    objective = 'Objective/goal is mentioned in the document';
  }

  // Detect audience
  let audience = 'General audience (not specified)';
  if (hasKeyword(text, ['beginner', 'student', 'developer', 'engineer', 'manager', 'reader', 'user', 'professional'])) {
    audience = 'Specified audience detected in document';
  }

  const understanding = {
    title,
    objective,
    audience,
    wordCount: wc,
    sentenceCount: sc,
    estimatedReadTime: Math.ceil(wc / 200) + ' min'
  };

  // ── ii) Clarity ───────────────────────────────────────────────────────────
  const isClear = avgSentLen < 25;
  const hasLogicalFlow = sc > 3 && lines.length > 3;
  const confusingParts = [];

  if (avgSentLen > 30) confusingParts.push('Some sentences are too long (avg ' + Math.round(avgSentLen) + ' words/sentence). Break them up.');
  if (!hasHeadings(text) && wc > 150) confusingParts.push('No clear headings found — readers may struggle to navigate the document.');
  if (hasRepetition(text)) confusingParts.push('Repeated words detected — consider using synonyms for better readability.');

  const clarityScore = score([isClear, hasLogicalFlow, !hasRepetition(text), confusingParts.length === 0]);

  const clarity = {
    score: clarityScore,
    rating: scoreEmoji(clarityScore),
    isContentClear: isClear,
    hasLogicalFlow,
    confusingParts: confusingParts.length > 0 ? confusingParts : ['No major clarity issues detected ✓'],
    avgSentenceLength: Math.round(avgSentLen) + ' words'
  };

  // ── iii) Completeness ─────────────────────────────────────────────────────
  const hasIntro = hasIntroduction(text);
  const hasMain = hasMainContent(text);
  const hasConc = hasConclusion(text);
  const missingParts = [];

  if (!hasIntro) missingParts.push('Introduction / Overview section is missing');
  if (!hasMain) missingParts.push('Main content seems too brief or underdeveloped');
  if (!hasConc) missingParts.push('Conclusion / Summary section is missing');
  if (!hasExamples(text)) missingParts.push('No examples or illustrations found — consider adding some');

  const completenessScore = score([hasIntro, hasMain, hasConc, wc > 200, hasExamples(text)]);

  const completeness = {
    score: completenessScore,
    rating: scoreEmoji(completenessScore),
    hasIntroduction: hasIntro,
    hasMainContent: hasMain,
    hasConclusion: hasConc,
    hasExamples: hasExamples(text),
    missingParts: missingParts.length > 0 ? missingParts : ['All major sections are present ✓']
  };

  // ── iv) Accuracy ──────────────────────────────────────────────────────────
  // Rule-based accuracy checks (heuristic)
  const contradictions = [];
  if (/always|never|100%|guaranteed|impossible/i.test(text)) {
    contradictions.push('Absolute claims detected (e.g. "always", "never", "100%") — these may be inaccurate or overstated.');
  }

  const accuracyScore = score([
    contradictions.length === 0,
    hasExamples(text),
    wc > 100,
    !(/\bI think\b|\bmaybe\b|\bprobably\b/i.test(text) && wc < 100)
  ]);

  const accuracy = {
    score: accuracyScore,
    rating: scoreEmoji(accuracyScore),
    potentialIssues: contradictions.length > 0 ? contradictions : ['No obvious accuracy issues detected ✓'],
    hasExamples: hasExamples(text),
    note: 'Manual review recommended for domain-specific factual accuracy.'
  };

  // ── v) Structure / Presentation ───────────────────────────────────────────
  const hasHeadings_ = hasHeadings(text);
  const hasBullets = hasBulletPoints(text);
  const structureScore = score([hasHeadings_, hasBullets, wc > 100, lines.length > 5, sc > 4]);

  const structure = {
    score: structureScore,
    rating: scoreEmoji(structureScore),
    hasHeadings: hasHeadings_,
    hasBulletPoints: hasBullets,
    totalLines: lines.length,
    suggestions: [
      !hasHeadings_ ? '⚠️ Add headings to organize sections clearly' : '✓ Headings present',
      !hasBullets && wc > 150 ? '⚠️ Consider using bullet points for lists/steps' : '✓ Lists/bullets present',
      avgSentLen > 25 ? '⚠️ Shorten long sentences for better readability' : '✓ Sentence length is acceptable'
    ]
  };

  // ── vi) Technical / Practical ─────────────────────────────────────────────
  let technical = { applicable: false, note: 'No code or technical content detected in this document.' };

  if (hasCode_) {
    const hasOutput = hasKeyword(text, ['output', 'result', 'return', 'print', 'console', 'log', 'response']);
    const hasComments = /\/\/|#\s|\/\*/.test(text);
    const techScore = score([hasCode_, hasOutput, hasComments, lang !== null]);

    technical = {
      applicable: true,
      language: lang || 'Unknown',
      score: techScore,
      rating: scoreEmoji(techScore),
      hasCodeBlocks: hasCode_,
      hasOutputShown: hasOutput,
      hasComments,
      suggestions: [
        !hasOutput ? '⚠️ Show expected output/results for your code' : '✓ Output/results present',
        !hasComments ? '⚠️ Add comments to explain code logic' : '✓ Code comments present',
        !hasOutput && !hasComments ? '⚠️ Code needs explanation and expected results' : '✓ Code documentation looks good'
      ]
    };
  }

  // ── vii) Quality ──────────────────────────────────────────────────────────
  const isProfessional = !hasKeyword(text, ['lol', 'omg', 'btw', 'idk', 'gonna', 'wanna', 'kinda']);
  const isSimple = avgSentLen < 28;
  const noPassive = !hasPassiveVoice(text);
  const qualityScore = score([isProfessional, isSimple, noPassive, !hasRepetition(text), wc > 80]);

  const quality = {
    score: qualityScore,
    rating: scoreEmoji(qualityScore),
    isProfessionalTone: isProfessional,
    isSimpleLanguage: isSimple,
    excessivePassiveVoice: hasPassiveVoice(text),
    hasRepetition: hasRepetition(text),
    suggestions: [
      !isProfessional ? '⚠️ Remove informal language (slang, abbreviations)' : '✓ Professional tone maintained',
      hasPassiveVoice(text) ? '⚠️ Reduce passive voice — use active sentences' : '✓ Active voice mostly used',
      hasRepetition(text) ? '⚠️ Reduce word repetition — use varied vocabulary' : '✓ Vocabulary is varied'
    ]
  };

  // ── viii) Mistakes ────────────────────────────────────────────────────────
  const mistakes = [];

  if (!hasIntro) mistakes.push({ type: 'Missing Content', issue: 'No introduction section', severity: 'High' });
  if (!hasConc) mistakes.push({ type: 'Missing Content', issue: 'No conclusion section', severity: 'High' });
  if (!hasHeadings_ && wc > 200) mistakes.push({ type: 'Poor Structure', issue: 'Document lacks headings/sections', severity: 'Medium' });
  if (avgSentLen > 30) mistakes.push({ type: 'Poor Structure', issue: 'Sentences are too long and complex', severity: 'Medium' });
  if (contradictions.length > 0) mistakes.push({ type: 'Wrong Information', issue: contradictions[0], severity: 'High' });
  if (!hasExamples(text) && wc > 150) mistakes.push({ type: 'Missing Content', issue: 'No examples or illustrations provided', severity: 'Low' });
  if (!isProfessional) mistakes.push({ type: 'Quality Issue', issue: 'Informal language detected', severity: 'Medium' });
  if (hasCode_ && !technical.hasOutputShown) mistakes.push({ type: 'No Implementation', issue: 'Code present but no output/results shown', severity: 'High' });
  if (wc < 100) mistakes.push({ type: 'Missing Content', issue: 'Document is too brief — needs more detail', severity: 'High' });

  // ── ix) Correction Guidance ───────────────────────────────────────────────
  const corrections = mistakes.map(m => ({
    issue: m.issue,
    type: m.type,
    severity: m.severity,
    step1_pointOut: `Issue: "${m.issue}"`,
    step2_whyItMatters: getWhyItMatters(m.type),
    step3_question: getImprovementQuestion(m.type),
    step4_suggestedFix: getSuggestedFix(m.type, m.issue),
    step5_rewriteTask: getRewriteTask(m.type),
    step6_deadline: getSuggestedDeadline(m.severity)
  }));

  // ── x) Final Feedback ─────────────────────────────────────────────────────
  const overallScore = Math.round(
    (clarityScore + completenessScore + accuracyScore + structureScore + qualityScore) / 5
  );

  const finalFeedback = generateFinalFeedback(overallScore, mistakes, wc, understanding);

  // ── xi) Checklist ─────────────────────────────────────────────────────────
  const checklist = [
    { item: 'Topic clearly understood', passed: title.length > 3 },
    { item: 'Content is clear and readable', passed: clarityScore >= 60 },
    { item: 'All sections completed', passed: completenessScore >= 60 },
    { item: 'Information appears accurate', passed: accuracyScore >= 60 },
    { item: 'Structure and formatting proper', passed: structureScore >= 60 },
    { item: 'Professional quality maintained', passed: qualityScore >= 60 },
    { item: 'Examples/illustrations present', passed: hasExamples(text) },
    { item: 'Technical content validated', passed: !hasCode_ || (hasCode_ && technical.score >= 50) }
  ];

  // ── Return Final Result ───────────────────────────────────────────────────
  return {
    overallScore,
    overallRating: scoreEmoji(overallScore),
    understanding,
    clarity,
    completeness,
    accuracy,
    structure,
    technical,
    quality,
    mistakes,
    corrections,
    final_feedback: finalFeedback,
    checklist,
    analyzedAt: new Date().toISOString()
  };
}

// ─── Helper: Correction Guidance Generators ──────────────────────────────────

function getWhyItMatters(type) {
  const map = {
    'Missing Content': 'Missing sections make the document incomplete and hard to understand. Readers need context, content, and closure.',
    'Poor Structure': 'Poor structure makes even good content hard to follow. Structure guides the reader through your ideas.',
    'Wrong Information': 'Inaccurate or absolute claims reduce credibility. Readers lose trust when they spot errors.',
    'Quality Issue': 'Informal language reduces professionalism and may distract from the core message.',
    'No Implementation': 'Code without output leaves readers guessing. Always show what the code produces.',
    'Concept Mistake': 'Conceptual errors can mislead readers and create misunderstanding about the topic.'
  };
  return map[type] || 'This issue affects the overall quality and effectiveness of your document.';
}

function getImprovementQuestion(type) {
  const map = {
    'Missing Content': 'What key information does the reader need to understand this document fully?',
    'Poor Structure': 'How can you reorganize this content so a first-time reader can follow it easily?',
    'Wrong Information': 'Can you verify this claim with a reliable source or rephrase it to be more accurate?',
    'Quality Issue': 'How would you rewrite this section if presenting to a senior professional?',
    'No Implementation': 'What output does this code produce? Can you add a demonstration or screenshot?',
    'Concept Mistake': 'Is this concept accurately described? What sources support this explanation?'
  };
  return map[type] || 'How would you improve this section if given 30 minutes?';
}

function getSuggestedFix(type, issue) {
  const map = {
    'Missing Content': 'Add the missing section. Start with a brief paragraph and expand with key points.',
    'Poor Structure': 'Use headings (##), bullet points (-), and numbered lists to organize content clearly.',
    'Wrong Information': 'Remove absolute claims. Replace with measured language: "typically", "often", "in most cases".',
    'Quality Issue': 'Replace informal words with professional equivalents. Proofread using tools like Grammarly.',
    'No Implementation': 'Add a code output block showing the result. Include sample input/output pairs.',
    'Concept Mistake': 'Research the concept again and rewrite the explanation with accurate terminology.'
  };
  return map[type] || `Review and revise the section related to: "${issue}"`;
}

function getRewriteTask(type) {
  const map = {
    'Missing Content': 'Write a 3-5 sentence paragraph for the missing section covering: what, why, and how.',
    'Poor Structure': 'Restructure using: 1 heading + 3 bullet points + 1 summary sentence.',
    'Wrong Information': 'Rewrite the claim removing absolute language and adding a qualifying phrase.',
    'Quality Issue': 'Rewrite the informal paragraph in a formal, concise professional tone.',
    'No Implementation': 'Add a properly formatted code block with a comment and its expected output.',
    'Concept Mistake': 'Write a corrected 2-3 sentence explanation of the concept with an example.'
  };
  return map[type] || 'Revise and resubmit the affected section with improvements applied.';
}

function getSuggestedDeadline(severity) {
  const map = { 'High': '24 hours', 'Medium': '48 hours', 'Low': '1 week' };
  return map[severity] || '48 hours';
}

// ─── Final Feedback Generator ─────────────────────────────────────────────────

function generateFinalFeedback(overallScore, mistakes, wc, understanding) {
  const highIssues = mistakes.filter(m => m.severity === 'High').map(m => m.issue);
  const medIssues = mistakes.filter(m => m.severity === 'Medium').map(m => m.issue);

  let feedback = '';

  if (overallScore >= 80) {
    feedback = `This document demonstrates strong quality and a clear understanding of the topic "${understanding.title}". `;
    feedback += `The content is well-structured and professionally written. `;
    if (highIssues.length > 0) feedback += `However, there are a few areas to address: ${highIssues.join('; ')}. `;
    feedback += `Overall, this is a solid piece of work that needs only minor refinements before it is fully polished.`;
  } else if (overallScore >= 55) {
    feedback = `This document shows good effort and covers the core ideas around "${understanding.title}". `;
    feedback += `However, improvements are needed in several areas. `;
    if (highIssues.length > 0) feedback += `Priority issues include: ${highIssues.join('; ')}. `;
    if (medIssues.length > 0) feedback += `Additionally, consider addressing: ${medIssues.join('; ')}. `;
    feedback += `With focused revision, this document has the potential to reach a professional standard.`;
  } else {
    feedback = `This document is in its early stages and requires significant improvement before it meets professional standards. `;
    feedback += `The topic "${understanding.title}" has potential, but the current version lacks `;
    feedback += wc < 100 ? 'sufficient content (too brief), ' : '';
    feedback += !understanding.hasIntro ? 'a proper introduction, ' : '';
    feedback += highIssues.length > 0 ? `and needs to address: ${highIssues.slice(0, 2).join('; ')}. ` : '. ';
    feedback += `I encourage you to use the correction guidance below, revise each section carefully, and resubmit. Every great document starts with a draft — keep going!`;
  }

  return feedback;
}

module.exports = { analyzeDocument };
