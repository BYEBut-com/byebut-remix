#include <stdarg.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdlib.h>

void *byebut_sovereign_render_new(const char *prompt,
                                  const char *output_type,
                                  const char *format,
                                  uint32_t duration_secs,
                                  const char *quality,
                                  bool with_audio,
                                  uint32_t custom_width,
                                  uint32_t custom_height);

void byebut_sovereign_render_free(void *handle);

int byebut_sovereign_render_execute(void *handle,
                                    uint8_t *out_bytes,
                                    int *out_len,
                                    int *out_width,
                                    int *out_height);

void *byebut_character_consistency_new(void);

void byebut_character_consistency_free(void *handle);

int byebut_character_consistency_check(void *handle,
                                       const uint8_t *frames_data,
                                       int frame_count,
                                       int width,
                                       int height,
                                       float *consistency_score);

void *byebut_code_gen_new(void);

void byebut_code_gen_free(void *handle);

int byebut_code_gen_generate(void *handle,
                             const char *prompt,
                             const char *language,
                             const char *context,
                             char *out_code,
                             int *out_len);
