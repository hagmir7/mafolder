<?php

namespace Database\Factories;

use App\Models\BlogPost;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<BlogPost> */
class BlogPostFactory extends Factory
{
    public function definition(): array
    {
        return [
            'title' => fake()->sentence(5),
            'excerpt' => fake()->paragraph(3),
            'content' => fake()->paragraphs(3, true),
            'content_format' => 'plain',
            'is_published' => false,
        ];
    }
}
