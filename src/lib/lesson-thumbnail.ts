import { supabase } from "@/integrations/supabase/client";

const bucket = "course-thumbnails";
const imageTypes: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function saveLessonThumbnail(courseId: string, lessonId: string, file: File) {
  const extension = imageTypes[file.type];
  if (!extension || file.size > 5 * 1024 * 1024 || file.size === 0) {
    throw new Error("Choose a JPG, PNG, or WebP thumbnail of 5 MB or less");
  }

  const { data: existing, error: lookupError } = await (supabase as any)
    .from("lessons").select("thumbnail_path").eq("id", lessonId).eq("course_id", courseId).single();
  if (lookupError) throw lookupError;

  const path = `lessons/${courseId}/${lessonId}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await supabase.storage.from(bucket).upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (uploadError) throw new Error(`Thumbnail upload failed: ${uploadError.message}`);

  const thumbnailUrl = supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  const { error: updateError } = await (supabase as any).from("lessons")
    .update({ thumbnail_url: thumbnailUrl, thumbnail_path: path })
    .eq("id", lessonId).eq("course_id", courseId);
  if (updateError) {
    await supabase.storage.from(bucket).remove([path]);
    throw updateError;
  }

  if (existing?.thumbnail_path) {
    const { error: removeError } = await supabase.storage.from(bucket).remove([existing.thumbnail_path]);
    if (removeError) console.error("Could not remove previous lesson thumbnail", removeError);
  }
}
