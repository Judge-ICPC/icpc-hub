/**
 * اللغات المدعومة وربطها بالصور والـ runtimes.
 * أسماء الصور بتتبني من judge/build-images.sh على الـ VPS.
 */
export const LANGUAGES = Object.freeze({
  cpp: {
    label: 'C++17',
    dockerImage: 'icpc-judge-cpp:latest',
    fileName: 'main.cpp',
    piston: { language: 'c++', fallbackVersion: '10.2.0' },
    // Judge0: الاسم بيتقرا من /languages وقت التشغيل، وأحدث نسخة هي اللي بتتختار.
    // pin = النسخة اللي بنحكم بيها. لو اتشالت من الخدمة العامة، بنرجع لأحدث نسخة.
    judge0: { namePattern: /^C\+\+ \(GCC/, fallbackPattern: /^C\+\+ \((GCC|Clang)/, pin: 'C++ (GCC 14.1.0)' },
    godbolt: { compiler: 'g141', userArguments: '-std=c++17 -O2' },
    wandbox: { language: 'C++', namePattern: /^gcc-\d+\.\d+\.\d+$/, fallbackCompiler: 'gcc-13.2.0', options: 'c++17' },
  },
  python: {
    label: 'Python 3',
    dockerImage: 'icpc-judge-python:latest',
    fileName: 'main.py',
    piston: { language: 'python', fallbackVersion: '3.10.0' },
    judge0: { namePattern: /^Python \(3/, fallbackPattern: /^Python (?:for ML )?\(3/, pin: 'Python (3.13.2)' },
    godbolt: { compiler: 'python312', userArguments: '' },
    wandbox: { language: 'Python', namePattern: /^cpython-3\./, fallbackCompiler: 'cpython-3.15.2', options: '' },
  },
  java: {
    label: 'Java 17',
    dockerImage: 'icpc-judge-java:latest',
    fileName: 'Main.java',
    piston: { language: 'java', fallbackVersion: '15.0.2' },
    judge0: { namePattern: /^Java \((OpenJDK|JDK)/, fallbackPattern: /^Java \((OpenJDK|JDK)/, pin: 'Java (JDK 17.0.6)' },
    godbolt: { compiler: 'java2100', userArguments: '' },
    wandbox: { language: 'Java', namePattern: /^openjdk-/, fallbackCompiler: 'openjdk-jdk-22+36', options: '' },
  },
});

export const SUPPORTED_LANGUAGES = Object.keys(LANGUAGES);

export function assertLanguage(language) {
  if (!LANGUAGES[language]) throw new Error(`لغة غير مدعومة: ${language}`);
  return LANGUAGES[language];
}
