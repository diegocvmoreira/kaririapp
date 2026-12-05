import React, { useRef, useState } from 'react';
import {
  UploadCloud,
  Camera,
  X,
  Star,
  Link as LinkIcon,
  Plus,
  AlertCircle,
  Loader2,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { PlacePhotoPlaceholder } from './PlacePhotoPlaceholder';
import { prepareImageForUpload } from '../../utils/prepareImageForUpload';
import { uploadImage } from '../../services/api/uploads';

interface PhotoUploadSectionProps {
  coverImage: string;
  onChangeCoverImage: (url: string) => void;
  galleryImages?: string[];
  onChangeGalleryImages?: (images: string[]) => void;
  categoryName?: string;
  categorySlug?: string;
  placeName?: string;
  maxFiles?: number;
  label?: string;
  description?: string;
  onUploadingChange?: (isUploading: boolean) => void;
}

export const PhotoUploadSection: React.FC<PhotoUploadSectionProps> = ({
  coverImage,
  onChangeCoverImage,
  galleryImages = [],
  onChangeGalleryImages,
  categoryName = 'Local',
  categorySlug = '',
  placeName = '',
  maxFiles = 9, // 1 capa + até 8 fotos adicionais
  label = 'Fotos do Local',
  description = 'Envie fotos reais do estabelecimento ou espaço para enriquecer o catálogo do Kariri.app.',
  onUploadingChange,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [brokenUrls, setBrokenUrls] = useState<Record<string, boolean>>({});
  const [retryVersions, setRetryVersions] = useState<Record<string, number>>({});

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  // Consolida lista de todas as fotos garantindo somente URLs válidas http/https (rejeita Base64 data: URLs)
  const allPhotos = Array.from(
    new Set(
      [coverImage, ...galleryImages].filter(
        (url): url is string => Boolean(url) && /^https?:\/\//i.test(url.trim())
      )
    )
  );

  const appendPhotoUrl = (url: string) => {
    const validGallery = (galleryImages || []).filter((p) => /^https?:\/\//i.test(p));
    if (!coverImage || !/^https?:\/\//i.test(coverImage)) {
      onChangeCoverImage(url);
      if (onChangeGalleryImages) {
        onChangeGalleryImages(Array.from(new Set([url, ...validGallery])));
      }
    } else {
      const nextGallery = Array.from(new Set([coverImage, ...validGallery, url]));
      if (onChangeGalleryImages) {
        onChangeGalleryImages(nextGallery);
      }
    }
  };

  const handleFiles = async (filesList: FileList | File[] | null) => {
    if (!filesList || filesList.length === 0) return;

    const filesArray = Array.from(filesList).filter((f) => f.type.startsWith('image/'));
    if (filesArray.length === 0) {
      setErrorMsg('Por favor, selecione arquivos de imagem válidos (JPEG, PNG ou WebP).');
      return;
    }

    const availableSlots = maxFiles - allPhotos.length;
    if (availableSlots <= 0) {
      setErrorMsg(`Limite máximo de ${maxFiles} imagens já foi atingido.`);
      return;
    }

    const toProcess = filesArray.slice(0, availableSlots);
    if (filesArray.length > availableSlots) {
      setErrorMsg(`Apenas ${availableSlots} imagens puderam ser enviadas devido ao limite máximo de ${maxFiles}.`);
    } else {
      setErrorMsg(null);
    }

    setIsUploading(true);
    onUploadingChange?.(true);

    let currentCover = coverImage && /^https?:\/\//i.test(coverImage.trim()) ? coverImage.trim() : '';
    let currentGallery = Array.from(
      new Set(
        [currentCover, ...(galleryImages || [])].filter(
          (p): p is string => Boolean(p) && /^https?:\/\//i.test(p.trim())
        )
      )
    );

    try {
      for (let i = 0; i < toProcess.length; i++) {
        const file = toProcess[i];
        setUploadStatus(`Otimizando e enviando imagem ${i + 1} de ${toProcess.length}...`);

        // 1. Otimização no frontend (compressão para WebP, redimensionamento até 1920px, limite ~1.5MB)
        const optimizedFile = await prepareImageForUpload(file);

        // 2. Upload para a API (POST /uploads/images via multipart/form-data)
        const uploaded = await uploadImage(optimizedFile);

        if (uploaded?.url) {
          const uploadedUrl = uploaded.url.trim();
          if (!currentCover) {
            currentCover = uploadedUrl;
            onChangeCoverImage(uploadedUrl);
          }
          currentGallery = Array.from(new Set([...currentGallery, uploadedUrl]));
          if (onChangeGalleryImages) {
            onChangeGalleryImages(currentGallery);
          }
        } else {
          throw new Error('O servidor não retornou a URL da imagem enviada.');
        }
      }

      setUploadStatus('');
    } catch (err: unknown) {
      console.error('Falha no upload de imagem:', err);
      const errObj = err as { message?: string; userFriendlyMessage?: string };
      setErrorMsg(
        errObj?.message ||
          errObj?.userFriendlyMessage ||
          'Não foi possível enviar a imagem. Verifique sua conexão e tente novamente.'
      );
    } finally {
      setIsUploading(false);
      onUploadingChange?.(false);
      setUploadStatus('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  const handleAddUrl = () => {
    if (!urlInput.trim()) return;
    const url = urlInput.trim();

    // Rejeição explícita de imagens Base64
    if (url.startsWith('data:')) {
      setErrorMsg('Imagens codificadas em Base64 não são aceitas pela API. Forneça uma URL pública iniciando com https://');
      return;
    }

    if (!/^https?:\/\//i.test(url)) {
      setErrorMsg('Informe uma URL de imagem válida iniciando com https://');
      return;
    }

    if (allPhotos.includes(url)) {
      setErrorMsg('Esta URL de imagem já foi adicionada.');
      return;
    }

    if (allPhotos.length >= maxFiles) {
      setErrorMsg(`Limite máximo de ${maxFiles} imagens atingido.`);
      return;
    }

    appendPhotoUrl(url);
    setUrlInput('');
    setErrorMsg(null);
  };

  const handleSetAsCover = (photoUrl: string) => {
    if (!/^https?:\/\//i.test(photoUrl)) return;
    onChangeCoverImage(photoUrl);
    if (onChangeGalleryImages) {
      const nextGallery = [photoUrl, ...allPhotos.filter((p) => p !== photoUrl)];
      onChangeGalleryImages(nextGallery);
    }
  };

  const handleRemovePhoto = (photoUrl: string) => {
    setBrokenUrls((prev) => {
      if (!prev[photoUrl]) return prev;
      const next = { ...prev };
      delete next[photoUrl];
      return next;
    });
    const remaining = allPhotos.filter((p) => p !== photoUrl);
    if (photoUrl === coverImage) {
      onChangeCoverImage(remaining[0] || '');
    }
    if (onChangeGalleryImages) {
      onChangeGalleryImages(remaining);
    }
  };

  const handleRetryImage = (photoUrl: string) => {
    setBrokenUrls((prev) => ({ ...prev, [photoUrl]: false }));
    setRetryVersions((prev) => ({ ...prev, [photoUrl]: (prev[photoUrl] || 0) + 1 }));
    setErrorMsg(null);
  };

  return (
    <div className="space-y-4">
      {/* Inputs de arquivo para Galeria e Câmera */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/jpg"
        multiple
        disabled={isUploading}
        onChange={(e) => handleFiles(e.target.files)}
        className="hidden"
        id="photo-upload-input"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/jpg"
        capture="environment"
        disabled={isUploading}
        onChange={(e) => handleFiles(e.target.files)}
        className="hidden"
        id="photo-camera-input"
      />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
        <div>
          <label className="block font-bold text-gray-900 text-sm">
            {label}
          </label>
          <p className="text-xs text-gray-500">{description}</p>
        </div>

        <span className="text-xs font-semibold text-gray-500 bg-gray-100 px-2.5 py-1 rounded-full self-start sm:self-auto">
          {allPhotos.length} de {maxFiles} fotos
        </span>
      </div>

      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2 animate-in fade-in">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <div className="flex-1">
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-red-500 hover:text-red-800 text-xs font-bold"
          >
            Fechar
          </button>
        </div>
      )}

      {isUploading && (
        <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-700 flex items-center gap-2.5 animate-pulse">
          <Loader2 className="w-4 h-4 animate-spin text-[#DE1F2A]" />
          <span className="font-semibold">{uploadStatus || 'Otimizando e enviando foto...'}</span>
        </div>
      )}

      {/* Botões de Ação Direta: Galeria e Câmera com Upload e Otimização WebP */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Opção 1: Escolher fotos da galeria ou arrastar */}
        <div
          onClick={() => !isUploading && fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!isUploading && e.dataTransfer.files) {
              handleFiles(e.dataTransfer.files);
            }
          }}
          className={`border-2 border-dashed rounded-2xl p-4 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition min-h-[95px] ${
            isUploading
              ? 'bg-gray-50 border-gray-200 opacity-60 cursor-not-allowed'
              : 'border-gray-200 hover:border-[#DE1F2A]/50 bg-white hover:bg-red-50/20 active:scale-[0.99] group'
          }`}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !isUploading) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          aria-label="Escolher fotos da galeria ou arrastar arquivos"
        >
          <div className="w-8 h-8 rounded-lg bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-500 group-hover:text-[#DE1F2A] group-hover:border-[#DE1F2A]/30 transition">
            <UploadCloud className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-gray-700 group-hover:text-gray-900 transition">
              Escolher da Galeria / Arquivo Local
            </p>
            <p className="text-[10px] text-gray-400">
              Otimização WebP automática (até 15 MB)
            </p>
          </div>
        </div>

        {/* Opção 2: Tirar foto diretamente (Câmera no mobile) */}
        <button
          type="button"
          disabled={isUploading}
          onClick={() => cameraInputRef.current?.click()}
          className={`border-2 border-dashed rounded-2xl p-4 flex flex-col items-center justify-center gap-1.5 text-center transition min-h-[95px] ${
            isUploading
              ? 'bg-gray-50 border-gray-200 opacity-60 cursor-not-allowed'
              : 'border-gray-200 hover:border-[#DE1F2A]/50 bg-white hover:bg-red-50/20 active:scale-[0.99] group'
          }`}
          aria-label="Tirar foto com a câmera"
        >
          <div className="w-8 h-8 rounded-lg bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-500 group-hover:text-[#DE1F2A] group-hover:border-[#DE1F2A]/30 transition">
            <Camera className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-gray-700 group-hover:text-gray-900 transition">
              Tirar Foto com a Câmera
            </p>
            <p className="text-[10px] text-gray-400">
              Captura direta pelo celular ou webcam
            </p>
          </div>
        </button>
      </div>

      {/* Opção Alternativa: Adicionar por Link/URL pública */}
      <div className="space-y-2 bg-gray-50/80 p-3.5 rounded-2xl border border-gray-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <LinkIcon className="w-3.5 h-3.5 text-gray-500" />
            <span className="text-xs font-bold text-gray-800">
              Ou adicione via link direto (URL pública https://)
            </span>
          </div>
          <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 border border-gray-200">
            Opcional
          </span>
        </div>

        <div className="flex gap-2 pt-1">
          <div className="relative flex-1">
            <LinkIcon className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="url"
              value={urlInput}
              disabled={isUploading}
              onChange={(e) => setUrlInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddUrl();
                }
              }}
              placeholder="https://exemplo.com/foto-do-local.webp"
              className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:border-[#DE1F2A]"
            />
          </div>
          <button
            type="button"
            disabled={isUploading || !urlInput.trim()}
            onClick={handleAddUrl}
            className="px-4 py-2 bg-[#DE1F2A] hover:bg-[#C51620] text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 shadow-xs disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Adicionar</span>
          </button>
        </div>
        <p className="text-[10px] text-gray-500">
          Aceita URLs diretas de imagens hospedadas no Imgur, Cloudinary, Instagram ou site oficial.
        </p>
      </div>

      {/* Grade de Fotos Carregadas & Seleção da Imagem Destacada (Capa) */}
      {allPhotos.length > 0 ? (
        <div className="space-y-2 pt-2 border-t border-gray-100">
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span className="font-bold text-gray-800">
              Galeria selecionada ({allPhotos.length}/{maxFiles})
            </span>
            <span className="text-[11px] text-gray-500">
              A foto com estrela vermelha é a <strong>Capa Principal</strong>
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {allPhotos.map((photo, idx) => {
              const isCover = photo === coverImage;
              const isBroken = Boolean(brokenUrls[photo]);
              const retryKey = retryVersions[photo] || 0;
              const imgSrc = retryKey > 0
                ? `${photo}${photo.includes('?') ? '&' : '?'}retry=${retryKey}`
                : photo;

              return (
                <div
                  key={`${photo}-${idx}`}
                  className={`group relative aspect-[4/3] rounded-2xl overflow-hidden border-2 bg-gray-100 transition shadow-2xs ${
                    isBroken
                      ? 'border-red-300 bg-red-50'
                      : isCover
                      ? 'border-[#DE1F2A] ring-2 ring-[#DE1F2A]/30'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  {isBroken ? (
                    <div className="w-full h-full flex flex-col items-center justify-center p-2.5 text-center gap-1.5 bg-red-50">
                      <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
                      <span className="text-[10px] font-bold text-red-700 leading-tight">
                        Falha ao carregar imagem
                      </span>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <button
                          type="button"
                          onClick={() => handleRetryImage(photo)}
                          className="px-2 py-1 rounded-lg bg-white border border-red-200 text-red-700 hover:bg-red-100 text-[10px] font-bold flex items-center gap-1 transition"
                        >
                          <RefreshCw className="w-2.5 h-2.5" />
                          <span>Tentar novamente</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(photo)}
                          className="p-1 rounded-lg bg-red-600 hover:bg-red-700 text-white transition"
                          title="Remover foto"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <img
                        key={retryKey}
                        src={imgSrc}
                        alt={`Foto ${idx + 1}`}
                        onLoad={() => {
                          if (brokenUrls[photo]) {
                            setBrokenUrls((prev) => ({ ...prev, [photo]: false }));
                          }
                        }}
                        onError={() => {
                          setBrokenUrls((prev) => ({ ...prev, [photo]: true }));
                          setErrorMsg('Uma ou mais imagens não puderam ser carregadas pela URL retornada. Você pode tentar novamente ou remover a foto.');
                        }}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        loading="lazy"
                      />

                      {/* Badge de Capa */}
                      {isCover && (
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-black bg-[#DE1F2A] text-white shadow-xs flex items-center gap-1 z-10">
                          <Star className="w-2.5 h-2.5 fill-white" />
                          <span>Capa (Destaque)</span>
                        </span>
                      )}

                      {/* Ações interativas */}
                      <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-2">
                        {!isCover && (
                          <button
                            type="button"
                            onClick={() => handleSetAsCover(photo)}
                            className="px-2 py-1 rounded-xl bg-white/90 hover:bg-white text-gray-900 text-[10px] font-bold transition flex items-center gap-1 shadow-sm"
                            title="Definir como foto de capa"
                          >
                            <Star className="w-3 h-3 text-amber-500" />
                            <span>Definir Capa</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(photo)}
                          className="p-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white transition shadow-sm"
                          title="Remover foto"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Preview Categorizado quando nenhuma foto for enviada */
        <div className="rounded-2xl border border-gray-200 overflow-hidden bg-gray-50 p-4">
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <div className="w-32 h-24 rounded-xl overflow-hidden shrink-0">
              <PlacePhotoPlaceholder
                categoryName={categoryName}
                categorySlug={categorySlug}
                placeName={placeName}
                size="thumb"
              />
            </div>
            <div className="text-center sm:text-left space-y-1">
              <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                Sem fotos anexadas ainda
              </span>
              <p className="text-xs font-semibold text-gray-800">
                O local será exibido inicialmente com a ilustração temática de {categoryName}.
              </p>
              <p className="text-[11px] text-gray-500">
                Recomendamos enviar pelo menos 1 foto para dar credibilidade e destacar a página na busca.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
