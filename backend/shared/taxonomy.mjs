// Categories exactly as they appear on the Hub's "AI Tools" and "AI User Notes" Canvas pages.
// Admins assign these tags when they approve a submission (the forms don't ask for them).

export const SCHOOLS = {
  sonas: 'School of Nursing & Allied Health Sciences',
  soe: 'School of Education',
  sbt: 'School of Business & Technology',
  sas: 'School of Arts & Sciences',
};

export const TOOL_TAGS = {
  // By Technology
  'gen-ai-llms': 'Generative AI & LLMs',
  'machine-learning': 'Machine Learning',
  coding: 'Coding',
  nlp: 'Natural Language Processing',
  'computer-vision': 'Computer Vision',
  'agentic-ai': 'Agentic AI',
  training: 'Training',
  // By Application
  'content-generation': 'Content Generation',
  search: 'Search',
  'data-analysis': 'Data Analysis',
  'productivity-workflow': 'Productivity & Workflow',
  research: 'Research',
};

export const NOTE_TAGS = {
  // By Class Type
  lecture: 'Lecture',
  lab: 'Lab',
  project: 'Project',
  online: 'Online',
  discussion: 'Discussion',
  creative: 'Creative',
  'proper-use': 'Proper Use',
  // By Purpose (Project, Discussion and Creative are shared with Class Type)
  writing: 'Writing',
  research: 'Research',
  debate: 'Debate',
  coding: 'Coding',
  'critical-thinking': 'Critical Thinking',
  // By Sequence
  'course-development': 'Course Development',
  'before-class': 'Before Class',
  'during-class': 'During Class',
  'after-class': 'After Class',
};

export const TYPES = ['tool', 'note'];

export function tagsFor(type) {
  return type === 'tool' ? TOOL_TAGS : NOTE_TAGS;
}
