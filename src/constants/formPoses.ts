export interface FormPosePreset {
  id: string;
  label: string;
  shortLabel: string;
  cue: string;
}

export const WEEKLY_FORM_POSES: FormPosePreset[] = [
  {
    id: 'front_relaxed',
    label: 'Спереди расслабленно',
    shortLabel: 'Спереди',
    cue: 'Общий силуэт, ширина плеч и талия',
  },
  {
    id: 'side_relaxed',
    label: 'Сбоку расслабленно',
    shortLabel: 'Сбоку',
    cue: 'Осанка, глубина груди, дельты и живот',
  },
  {
    id: 'back_relaxed',
    label: 'Со спины расслабленно',
    shortLabel: 'Со спины',
    cue: 'Ширина широчайших, V-разворот и трапеции',
  },
  {
    id: 'front_double_bi',
    label: 'Двойной бицепс спереди',
    shortLabel: '2 бицепса спереди',
    cue: 'Пик бицепсов, плечи, широчайшие и пресс',
  },
  {
    id: 'back_double_bi',
    label: 'Двойной бицепс сзади',
    shortLabel: '2 бицепса сзади',
    cue: 'Толщина и детализация спины, задние дельты',
  },
  {
    id: 'side_chest',
    label: 'Грудь сбоку',
    shortLabel: 'Грудь сбоку',
    cue: 'Толщина грудных, передняя дельта, рука и бедро',
  },
  {
    id: 'abs_thighs',
    label: 'Пресс и бёдра',
    shortLabel: 'Пресс и ноги',
    cue: 'Рельеф пресса и сепарация квадрицепсов',
  },
];

export const FORM_PHOTO_GUIDE_NOTE =
  'Как фоткаться для честного отчёта: снимай 1 раз в неделю в одинаковых условиях — лучше утром натощак без пампа (либо всегда на пампе после зала, но не смешивай разные состояния), при одном и том же освещении и с одного расстояния.';
